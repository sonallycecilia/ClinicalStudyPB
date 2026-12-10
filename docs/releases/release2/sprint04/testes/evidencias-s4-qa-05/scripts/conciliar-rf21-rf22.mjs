// Concilia RF21/RF22: contagem direta no PostgreSQL x GET /dashboard x GET /report, por Pesquisador e Coordenador,
// Cópia para documentação: a senha das contas de demonstração vem de DEMO_PASSWORD (ver backend/scripts/seed-demo.mjs).
// mais isolamento por perfil. Uso: node conciliar-rf21-rf22.mjs <massa.json> <arquivo-senha> <rotulo> <saida.json>
// DATABASE_URL vem do ambiente. Nada de senha ou token é gravado.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/dev/ClinicalStudyPB/backend/package.json');
const { Client } = require('pg');

const [massFile, passFile, label, outFile] = process.argv.slice(2);
const mass = JSON.parse(readFileSync(massFile, 'utf8'));
const PASS = readFileSync(passFile, 'utf8').trim();
const API = mass.apiUrl;

async function call(method, path, token) {
  const r = await fetch(`${API}${path}`, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const login = async (email, password) => (await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })).json()).accessToken;

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
async function direct(studyId) {
  const q = async (sql) => (await db.query(sql, [studyId])).rows;
  const [s] = await q('SELECT limite_participantes AS lim, participantes_vinculados AS linked FROM estudos WHERE id_estudo = $1');
  const [{ n: candidates }] = await q('SELECT count(*)::int AS n FROM candidatos WHERE id_estudo = $1');
  const parts = await q(`SELECT p.status, count(*)::int AS n FROM participacoes_estudo p JOIN candidatos c USING (id_candidato) WHERE c.id_estudo = $1 GROUP BY p.status`);
  const visits = await q(`SELECT v.status, count(*)::int AS n FROM visitas v JOIN participacoes_estudo p USING (id_participacao) JOIN candidatos c USING (id_candidato) WHERE c.id_estudo = $1 GROUP BY v.status ORDER BY v.status`);
  const recruitment = await q('SELECT status_recrutamento AS status, count(*)::int AS n FROM candidatos WHERE id_estudo = $1 GROUP BY 1 ORDER BY 1');
  const included = parts.reduce((a, p) => a + p.n, 0);
  const withdrawn = parts.find((p) => p.status === 'Retirado')?.n ?? 0;
  const v = (st) => visits.find((x) => x.status === st)?.n ?? 0;
  return {
    raw: { limit: s.lim, linkedCounter: s.linked, participationsByStatus: Object.fromEntries(parts.map((p) => [p.status, p.n])) },
    summary: {
      candidateCount: candidates, includedCount: included,
      availableSlots: Math.max(0, s.lim - Math.max(s.linked, included)),
      completedVisitCount: v('Realizada'), pendingVisitCount: v('Agendada'),
      withdrawalRatePercent: included === 0 ? null : Math.round((1000 * withdrawn) / included) / 10,
    },
    recruitment: recruitment.map((r) => ({ status: r.status, count: r.n })),
    visits: visits.map((r) => ({ status: r.status, count: r.n })),
  };
}

const tokens = {
  pesquisador: await login('marina.costa@clinicalstudypb.test', process.env.DEMO_PASSWORD),
  coordenador: await login('rafael.lima@clinicalstudypb.test', process.env.DEMO_PASSWORD),
  administrador: await login('ana.souza@clinicalstudypb.test', 'Admin123!'),
  coordenadorSemVinculo: await login(mass.isolation.coordinatorWithoutLink.email, PASS),
  pesquisadorOutro: await login(mass.isolation.researcherOther.email, PASS),
  participante: await login(mass.accounts.p1.email, PASS),
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const result = { label, at: new Date().toISOString(), studies: {}, isolation: [], ok: true };
for (const [key, study] of Object.entries(mass.studies)) {
  const expected = await direct(study.id);
  const entry = { code: study.code, title: study.title, direct: expected, checks: [] };
  for (const profile of ['pesquisador', 'coordenador']) {
    const dash = await call('GET', `/studies/${study.id}/dashboard`, tokens[profile]);
    const rep = await call('GET', `/studies/${study.id}/report`, tokens[profile]);
    const { studyId, ...dashSummary } = dash.body ?? {};
    const checks = {
      profile, dashboardStatus: dash.status, reportStatus: rep.status,
      dashboard: dashSummary,
      dashboardIgualBanco: same(dashSummary, expected.summary),
      reportSummaryIgualDashboard: same(rep.body?.summary, dashSummary),
      reportStudyCorreto: rep.body?.study?.id === study.id && rep.body?.study?.title === study.title,
      reportRecruitmentIgualBanco: same(rep.body?.recruitment, expected.recruitment),
      reportVisitsIgualBanco: same(rep.body?.visits, expected.visits),
      somaRecrutamentoIgualCandidatos: (rep.body?.recruitment ?? []).reduce((a, g) => a + g.count, 0) === dashSummary.candidateCount,
      generatedAt: rep.body?.generatedAt,
    };
    checks.ok = dash.status === 200 && rep.status === 200 && checks.dashboardIgualBanco && checks.reportSummaryIgualDashboard
      && checks.reportStudyCorreto && checks.reportRecruitmentIgualBanco && checks.reportVisitsIgualBanco && checks.somaRecrutamentoIgualCandidatos;
    if (!checks.ok) result.ok = false;
    entry.checks.push(checks);
  }
  result.studies[key] = entry;
}
const A = mass.studies.A.id;
for (const [who, token, expected] of [
  ['coordenadorSemVinculo', tokens.coordenadorSemVinculo, 403], ['pesquisadorOutro', tokens.pesquisadorOutro, 403],
  ['administrador', tokens.administrador, 403], ['participante', tokens.participante, 403], ['semToken', null, 401],
]) {
  for (const route of ['dashboard', 'report']) {
    const r = await call('GET', `/studies/${A}/${route}`, token);
    const ok = r.status === expected;
    if (!ok) result.ok = false;
    result.isolation.push({ who, route, expected, received: r.status, code: r.body?.codigo ?? r.body?.code ?? null, ok, vazouDados: Boolean(r.body?.candidateCount ?? r.body?.summary) });
  }
}
await db.end();
writeFileSync(outFile, `${JSON.stringify(result, null, 2)}\n`);
console.log(`${label}: ${result.ok ? 'CONCILIADO' : 'DIVERGENTE'}`);
for (const [k, s] of Object.entries(result.studies)) console.log(` ${k} ${s.code}: ${JSON.stringify(s.direct.summary)} | ${s.checks.map((c) => `${c.profile}=${c.ok ? 'ok' : 'FALHA'}`).join(' ')}`);
console.log(` isolamento: ${result.isolation.map((i) => `${i.who}/${i.route}=${i.received}`).join(' ')}`);
