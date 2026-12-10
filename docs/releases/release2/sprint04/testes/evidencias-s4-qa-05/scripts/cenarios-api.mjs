// Cenários de borda do contrato S4-PO-01 pela API (RF19-04 a 06, RF20-02 a 04, D05).
// Cópia para documentação: a senha das contas de demonstração vem de DEMO_PASSWORD (ver backend/scripts/seed-demo.mjs).
// Uso: node cenarios-api.mjs <massa.json> <arquivo-senha> <saida.json>   (DATABASE_URL no ambiente)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/dev/ClinicalStudyPB/backend/package.json');
const { Client } = require('pg');
const [massFile, passFile, outFile] = process.argv.slice(2);
const m = JSON.parse(readFileSync(massFile, 'utf8'));
const PASS = readFileSync(passFile, 'utf8').trim();
const API = m.apiUrl; const A = m.studies.A.id;
const db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const q = async (sql, v = []) => (await db.query(sql, v)).rows;

async function call(method, path, token, body) {
  const r = await fetch(`${API}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const login = async (email, pw) => (await call('POST', '/auth/login', null, { email, password: pw })).body.accessToken;
const T = {
  p1: await login(m.accounts.p1.email, PASS), p3: await login(m.accounts.p3.email, PASS), p5: await login(m.accounts.p5.email, PASS),
  coord: await login('rafael.lima@clinicalstudypb.test', process.env.DEMO_PASSWORD), pesq: await login('marina.costa@clinicalstudypb.test', process.env.DEMO_PASSWORD),
  coord2: await login(m.isolation.coordinatorWithoutLink.email, PASS),
};
const out = []; let ok = true;
const rec = (id, desc, expected, observed, pass) => { out.push({ id, desc, expected, observed, pass }); if (!pass) ok = false; console.log(`${pass ? 'APROVADO ' : 'REPROVADO'} ${id} ${desc} | esperado: ${expected} | obtido: ${observed}`); };
const visit = async (id) => (await q(`SELECT (data_agendada AT TIME ZONE 'America/Sao_Paulo')::date::text AS d, status FROM visitas WHERE id_visita = $1`, [id]))[0];
const reqs = async (id) => q(`SELECT id_solicitacao::text AS id, tipo, status FROM solicitacoes_visita WHERE id_visita = $1 ORDER BY solicitada_em`, [id]);
const audits = async () => (await q('SELECT count(*)::int AS n FROM auditoria'))[0].n;
const future = (days) => { const d = new Date(Date.now() + days * 86_400_000); return d.toISOString().slice(0, 10); };
const X = m.scheduledVisitsA.p1x, Y = m.scheduledVisitsA.p1y;

// RF19-04: confirmar Y, pedir troca, recusar -> data e confirmação preservadas.
const c1 = await call('PUT', `/me/visits/${Y}/confirmation`, T.p1);
const c2 = await call('PUT', `/me/visits/${Y}/confirmation`, T.p1);
rec('RF19-01b', 'Confirmar duas vezes pela API', '200 e mesmo confirmedAt', `${c1.status}/${c2.status}, mesmo instante=${c1.body?.confirmedAt === c2.body?.confirmedAt}`, c1.status === 200 && c2.status === 200 && c1.body?.confirmedAt === c2.body?.confirmedAt);
const ry = await call('POST', `/me/visits/${Y}/reschedule-requests`, T.p1, { reason: 'Cenário RF19-04 QA05', suggestedDate: future(25) });
const dy = await call('PATCH', `/studies/${A}/reschedule-requests/${ry.body?.requestId}`, T.coord, { status: 'Recusada' });
const meY = (await call('GET', '/me/visits?scope=upcoming', T.p1)).body?.find?.((v) => v.scheduledVisitId === Y || v.id === Y);
const vy = await visit(Y);
rec('RF19-04', 'Recusar troca de visita confirmada', 'data 17/12 mantida e confirmação preservada', `pedido ${ry.status}, decisão ${dy.status}, data ${vy.d}, attendanceConfirmed=${meY?.attendanceConfirmed}`, ry.status === 201 && dy.status === 200 && vy.d === '2026-12-17' && meY?.attendanceConfirmed === true);

// RF19-06: novo pedido em X, aceitar duas vezes, tentar recusar.
const before6 = await visit(X);
const rx = await call('POST', `/me/visits/${X}/reschedule-requests`, T.p1, { reason: 'Cenário RF19-06 QA05', suggestedDate: future(30) });
const rxDup = await call('POST', `/me/visits/${X}/reschedule-requests`, T.p1, { reason: 'Cenário RF19-06 QA05', suggestedDate: future(30) });
const rxDiff = await call('POST', `/me/visits/${X}/reschedule-requests`, T.p1, { reason: 'Outro motivo', suggestedDate: future(31) });
rec('RF19-02b', 'Reenvio idêntico e reenvio diferente com pedido pendente', '201, 200 com o mesmo pedido, 409', `${rx.status}, ${rxDup.status} (mesmo=${rx.body?.requestId === rxDup.body?.requestId}), ${rxDiff.status}`, rx.status === 201 && rxDup.status === 200 && rx.body?.requestId === rxDup.body?.requestId && rxDiff.status === 409);
// RF19-05 antes da decisão: P3 age sobre visita do P1; coordenador sem vínculo decide.
const p3x = await call('PUT', `/me/visits/${X}/confirmation`, T.p3);
const p3r = await call('POST', `/me/visits/${X}/reschedule-requests`, T.p3, { reason: 'intruso', suggestedDate: future(33) });
const c2d = await call('PATCH', `/studies/${A}/reschedule-requests/${rx.body?.requestId}`, T.coord2, { status: 'Aceita' });
const pesqd = await call('PATCH', `/studies/${A}/reschedule-requests/${rx.body?.requestId}`, T.pesq, { status: 'Aceita' });
const stillPending = (await reqs(X)).find((r) => r.id === rx.body?.requestId)?.status;
rec('RF19-05', 'Outro participante na visita do P1; coordenador sem vínculo e pesquisador decidindo', '403/404 e pedido ainda Pendente', `P3 confirmar ${p3x.status}, P3 pedir ${p3r.status}, coord sem vínculo ${c2d.status}, pesquisadora ${pesqd.status}, pedido ${stillPending}`, [403, 404].includes(p3x.status) && [403, 404].includes(p3r.status) && [403, 404].includes(c2d.status) && [403, 404].includes(pesqd.status) && stillPending === 'Pendente');
const a1 = await call('PATCH', `/studies/${A}/reschedule-requests/${rx.body?.requestId}`, T.coord, { status: 'Aceita' });
const a2 = await call('PATCH', `/studies/${A}/reschedule-requests/${rx.body?.requestId}`, T.coord, { status: 'Aceita' });
const inv = await call('PATCH', `/studies/${A}/reschedule-requests/${rx.body?.requestId}`, T.coord, { status: 'Recusada' });
const after6 = await visit(X);
const decAudits = (await q(`SELECT count(*)::int AS n FROM auditoria WHERE entidade = 'solicitacoes_visita' AND entidade_id = $1`, [rx.body?.requestId]))[0].n;
rec('RF19-06', 'Aceitar duas vezes e tentar recusar', '200, 200, 409; uma única troca de data e um evento', `${a1.status}, ${a2.status}, ${inv.status}; data ${before6.d} -> ${after6.d}; eventos ${decAudits}`, a1.status === 200 && a2.status === 200 && inv.status === 409 && after6.d === future(30) && decAudits === 1);

// RF20-02 e RF20-03 com P5.
const P5 = m.participationsA.p5.participationId;
const w1 = await call('POST', `/me/participations/${P5}/withdrawal-requests`, T.p5, {});
const w2 = await call('POST', `/me/participations/${P5}/withdrawal-requests`, T.p5, {});
const w3 = await call('POST', `/me/participations/${P5}/withdrawal-requests`, T.p5, { reason: 'Motivo diferente' });
const p5Status = (await q('SELECT status FROM participacoes_estudo WHERE id_participacao = $1', [P5]))[0].status;
rec('RF20-02', 'Repetir o pedido de retirada (reenvio) e enviar motivo diferente', '201, 200 com o mesmo pedido, 409; participação Ativo', `${w1.status}, ${w2.status} (mesmo=${w1.body?.requestId === w2.body?.requestId}), ${w3.status}; participação ${p5Status}`, w1.status === 201 && w2.status === 200 && w1.body?.requestId === w2.body?.requestId && w3.status === 409 && p5Status === 'Ativo');
const i1 = await call('POST', `/me/participations/${P5}/withdrawal-requests`, T.p3, {});
const i2 = await call('GET', `/studies/${A}/withdrawal-requests?status=Pendente`, T.coord2);
const i3 = await call('PUT', `/studies/${A}/withdrawal-requests/${w1.body?.requestId}/completion`, T.coord2);
const i4 = await call('PUT', `/studies/${A}/withdrawal-requests/${w1.body?.requestId}/completion`, T.pesq);
const stillW = (await q('SELECT processada_em IS NULL AS pend FROM solicitacoes_retirada WHERE id_solicitacao = $1', [w1.body?.requestId]))[0]?.pend;
rec('RF20-03', 'Outro participante, coordenador sem vínculo e pesquisadora na retirada do P5', '403/404, sem exposição e pedido pendente', `P3 pedir ${i1.status}, coord sem vínculo listar ${i2.status}, coord sem vínculo efetivar ${i3.status}, pesquisadora efetivar ${i4.status}, pendente=${stillW}`, [403, 404].includes(i1.status) && [403, 404].includes(i2.status) && [403, 404].includes(i3.status) && [403, 404].includes(i4.status) && stillW === true && !Array.isArray(i2.body));
// RF20-04: efetivar duas vezes.
const e1 = await call('PUT', `/studies/${A}/withdrawal-requests/${w1.body?.requestId}/completion`, T.coord);
const e2 = await call('PUT', `/studies/${A}/withdrawal-requests/${w1.body?.requestId}/completion`, T.coord);
const effAudits = (await q(`SELECT count(*)::int AS n FROM auditoria WHERE entidade = 'solicitacoes_retirada' AND entidade_id = $1`, [w1.body?.requestId]))[0].n;
const partAudits = (await q(`SELECT count(*)::int AS n FROM auditoria WHERE entidade = 'participacoes_estudo' AND entidade_id = $1 AND acao = 'ALTERAR_SITUACAO'`, [P5]))[0].n;
const p5Me = (await call('GET', '/me/studies', T.p5)).body?.find?.((s) => s.participationId === P5);
rec('RF20-04', 'Efetivar duas vezes e consultar o app', '200 e 200 com o mesmo completedAt; um evento de efetivação e um de situação; app com Retirado', `${e1.status}, ${e2.status}, mesmo completedAt=${e1.body?.completedAt === e2.body?.completedAt}; eventos efetivação ${effAudits}, situação ${partAudits}; app ${p5Me?.participationStatus}/${p5Me?.withdrawalRequest?.requestStatus}`, e1.status === 200 && e2.status === 200 && e1.body?.completedAt === e2.body?.completedAt && effAudits === 1 && partAudits === 1 && p5Me?.participationStatus === 'Retirado');

// D05: edição descritiva da visita prevista não gera evento.
const planned = m.studies.A.plannedVisitIds[0];
const before = await audits();
const ed = await call('PATCH', `/studies/${A}/visits/${planned}`, T.pesq, { name: 'Consulta inicial', description: 'Descrição revisada no cenário D05 (QA05).', intervalDays: null });
const after = await audits();
rec('D05', 'Edição descritiva da visita prevista com agendamento', '200 e nenhum evento novo de auditoria', `${ed.status}; eventos ${before} -> ${after}`, ed.status === 200 && after === before);

await db.end();
writeFileSync(outFile, `${JSON.stringify({ at: new Date().toISOString(), ok, cenarios: out }, null, 2)}\n`);
console.log(ok ? 'TODOS APROVADOS' : 'HÁ REPROVADOS');
