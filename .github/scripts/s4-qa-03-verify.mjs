// S4-QA-03: verificações somente de leitura no PostgreSQL e na API.
// Uso: node s4-qa-03-verify.mjs <pre|apos-aceite|final> <pasta de evidências> [arquivo privado de credenciais]
// Variável: DATABASE_URL. Todas as consultas rodam em BEGIN TRANSACTION READ ONLY e terminam em ROLLBACK:
// nenhum INSERT, UPDATE ou DELETE é executado. No modo final, a API é consultada com a conta do participante.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [mode, outDir, secretFile] = process.argv.slice(2);
if (!['pre', 'apos-aceite', 'final'].includes(mode) || !outDir) {
  console.error('Uso: node s4-qa-03-verify.mjs <pre|apos-aceite|final> <pasta de evidências> [credenciais]');
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error('Configure DATABASE_URL.');
  process.exit(2);
}
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { Client } = createRequire(path.join(repoRoot, 'backend/package.json'))('pg');
const massa = JSON.parse(fs.readFileSync(path.join(outDir, 'massa.json'), 'utf8'));
const stateFile = path.join(outDir, 'estado-entre-fluxos.json');

const lines = [`S4-QA-03 · verificação ${mode} · ${new Date().toISOString()}`];
let failures = 0;
function check(ok, description, detail = '') {
  if (!ok) failures += 1;
  lines.push(`${ok ? 'OK   ' : 'FALHA'} ${description}${detail ? ` (${detail})` : ''}`);
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query('BEGIN TRANSACTION READ ONLY');
const one = async (sql, params) => (await client.query(sql, params)).rows;

try {
  const link = await one(
    `SELECT u.perfil, u.status AS conta, c.id_estudo::text AS estudo, c.status_recrutamento,
            p.id_participacao::text AS participacao, p.status AS participacao_status
       FROM usuarios u
       JOIN candidatos c ON c.id_usuario = u.id_usuario
       JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
      WHERE u.id_usuario = $1 AND c.id_estudo = $2`,
    [massa.participantUserId, massa.studyId],
  );
  const accepts = await one(
    `SELECT id_aceite::text AS id, id_usuario::text AS usuario, id_estudo::text AS estudo, versao_termo,
            aceito_em
       FROM aceites_participante WHERE id_usuario = $1 AND id_estudo = $2`,
    [massa.participantUserId, massa.studyId],
  );
  const sessions = Number((await one('SELECT count(*)::int AS n FROM sessoes WHERE id_usuario = $1', [massa.participantUserId]))[0].n);

  if (mode === 'pre') {
    check(link.length === 1, 'conta, candidato, participação e estudo ligados', `${link.length} linha(s)`);
    const row = link[0] ?? {};
    check(row.perfil === 'Participante' && row.conta === 'Ativo', 'conta Participante ativa', `${row.perfil}/${row.conta}`);
    check(row.participacao === massa.participationId && row.participacao_status === 'Ativo', 'participação ativa no estudo', row.participacao_status);
    const visit = await one(
      `SELECT id_participacao::text AS participacao, id_visita_prevista::text AS prevista, status, data_agendada
         FROM visitas WHERE id_visita = $1`,
      [massa.scheduledVisitId],
    );
    check(visit.length === 1 && visit[0].participacao === massa.participationId && visit[0].prevista === massa.plannedVisitId,
      'visita agendada pertence à participação preparada');
    check(visit[0]?.status === 'Agendada' && new Date(visit[0].data_agendada) > new Date(), 'visita Agendada no futuro',
      visit[0] ? new Date(visit[0].data_agendada).toISOString() : 'ausente');
    check(accepts.length === 0, 'aceite do termo ainda pendente (nenhuma linha em aceites_participante)', `${accepts.length} linha(s)`);
    check(sessions === 0, 'nenhuma sessão aberta da conta antes do app', `${sessions} sessão(ões)`);
  }

  if (mode === 'apos-aceite') {
    check(accepts.length === 1, 'exatamente um aceite registrado pelo app', `${accepts.length} linha(s)`);
    const accept = accepts[0];
    check(accept?.versao_termo === massa.consentVersion, 'versão do termo igual à exibida', accept?.versao_termo);
    check(sessions === 1, 'uma sessão aberta pelo login no app', `${sessions} sessão(ões)`);
    fs.writeFileSync(stateFile, `${JSON.stringify({
      acceptId: accept?.id ?? null,
      acceptedAt: accept ? new Date(accept.aceito_em).toISOString() : null,
      sessionsAfterLogin: sessions,
    }, null, 2)}\n`);
  }

  if (mode === 'final') {
    const before = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    check(accepts.length === 1, 'aceite continua único depois da reabertura', `${accepts.length} linha(s)`);
    const accept = accepts[0];
    const acceptedAt = accept ? new Date(accept.aceito_em).toISOString() : null;
    check(accept?.id === before.acceptId, 'mesmo registro de aceite de antes da reabertura');
    check(accept?.usuario === massa.participantUserId && accept?.estudo === massa.studyId, 'usuário e estudo corretos');
    check(accept?.versao_termo === massa.consentVersion, 'versão correta', accept?.versao_termo);
    check(acceptedAt !== null && acceptedAt === before.acceptedAt, 'data e hora do aceite preenchidas e inalteradas', acceptedAt ?? 'ausente');
    const duplicates = await one(
      `SELECT count(*)::int AS n FROM aceites_participante
        WHERE id_usuario = $1 AND id_estudo = $2 AND versao_termo = $3`,
      [massa.participantUserId, massa.studyId, massa.consentVersion],
    );
    check(Number(duplicates[0].n) === 1, 'sem duplicidade para usuário, estudo e versão', `${duplicates[0].n}`);
    check(sessions === before.sessionsAfterLogin, 'reabertura sem novo login (mesmo número de sessões)', `${before.sessionsAfterLogin} → ${sessions}`);

    // Confirmação pela API com a conta do participante. Este login é da verificação, depois da contagem acima.
    const secrets = Object.fromEntries(fs.readFileSync(secretFile, 'utf8').split(/\r?\n/).filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    const api = massa.apiUrl.replace(/\/$/, '');
    const loginResponse = await fetch(`${api}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: secrets.S4QA03_EMAIL, password: secrets.S4QA03_PASSWORD }),
    });
    const loginBody = await loginResponse.json();
    const token = loginBody.accessToken ?? loginBody.access_token ?? loginBody.token;
    check(loginResponse.status === 201 && Boolean(token), 'login da verificação na API', String(loginResponse.status));
    const consentResponse = await fetch(`${api}/me/consents?estudo_id=${massa.studyId}`, { headers: { authorization: `Bearer ${token}` } });
    const consent = await consentResponse.json();
    check(consentResponse.status === 200 && consent.estado === 'aceito', 'GET /me/consents: estado aceito', `${consentResponse.status} ${consent.estado}`);
    check(consent.versao === massa.consentVersion, 'GET /me/consents: versão correta', consent.versao);
    check(Boolean(consent.aceito_em) && new Date(consent.aceito_em).toISOString() === acceptedAt,
      'GET /me/consents: aceito_em igual ao do banco', consent.aceito_em ?? 'ausente');
    const visitsResponse = await fetch(`${api}/me/visits?scope=upcoming`, { headers: { authorization: `Bearer ${token}` } });
    const visits = await visitsResponse.json();
    const visit = Array.isArray(visits) ? visits.find((item) => item.id === massa.scheduledVisitId) : undefined;
    check(visitsResponse.status === 200 && visit?.studyId === massa.studyId && visit?.participationId === massa.participationId,
      'GET /me/visits?scope=upcoming: visita da participação e do estudo corretos', String(visitsResponse.status));
    const contract = visit && typeof visit.attendanceConfirmed === 'boolean' && 'confirmedAt' in visit;
    lines.push(`INFO  contrato de /me/visits com attendanceConfirmed e confirmedAt: ${contract ? 'sim' : 'não (bloqueio B1)'}`);
    const logout = await fetch(`${api}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
    check(logout.status === 201, 'logout da verificação', String(logout.status));
  }
} finally {
  await client.query('ROLLBACK');
  await client.end();
}

lines.push(failures === 0 ? 'RESULTADO: APROVADO' : `RESULTADO: REPROVADO (${failures} falha(s))`);
fs.writeFileSync(path.join(outDir, `verificacao-${mode}.txt`), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
// exitCode em vez de process.exit(): no Windows, sair à força com conexões do fetch ainda fechando
// derruba o Node com uma assertion do libuv e troca o código de saída por 127.
process.exitCode = failures === 0 ? 0 : 1;
