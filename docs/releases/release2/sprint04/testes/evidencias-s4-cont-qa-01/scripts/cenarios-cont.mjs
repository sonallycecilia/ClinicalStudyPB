// S4-CONT-QA-01: massa A/B pela API e cenários da contingência do Coordenador.
// Uso: API_URL=http://localhost:PORTA DATABASE_URL=... DEMO_PASSWORD=... node cenarios-cont.mjs <arquivo-senha> <saida.json>
// Cópia para documentação: as senhas de demonstração vêm de DEMO_PASSWORD e ADMIN_PASSWORD (ver backend/scripts/seed-demo.mjs).
// As senhas vêm de arquivo ou do ambiente e nunca são impressas. Tokens não são gravados na saída.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('C:/dev/ClinicalStudyPB/backend/package.json');
const { Client } = require('pg');

const API = (process.env.API_URL ?? '').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(API)) throw new Error('API_URL local obrigatória.');
const [passFile, outFile] = process.argv.slice(2);
const PASS = readFileSync(passFile, 'utf8').trim();
const DEMO = process.env.DEMO_PASSWORD;
const db = new Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const q = async (sql, v = []) => (await db.query(sql, v)).rows;
const n = async (sql, v = []) => (await q(sql, v))[0].n;

async function call(method, path, token, body) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function must(method, path, token, body) {
  const r = await call(method, path, token, body);
  if (r.status >= 300) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(r.body?.mensagem ?? r.body?.message ?? '')}`);
  return r.body;
}
const login = async (email, pw) => {
  const r = await call('POST', '/auth/login', null, { email, password: pw });
  if (r.status !== 200 && r.status !== 201) throw new Error(`login ${email} -> ${r.status}`);
  return { token: r.body.accessToken, id: r.body.user.id };
};
const suffix = Date.now().toString(36).slice(-5);
const minutesFromNow = (m) => new Date(Date.now() + m * 60_000).toISOString();
const daysFromNow = (d, h = 12) => { const x = new Date(Date.now() + d * 86_400_000); x.setUTCHours(h, 0, 0, 0); return x.toISOString(); };
const dateOnly = (d) => daysFromNow(d).slice(0, 10);
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const out = []; let fails = 0;
const rec = (id, desc, expected, observed, pass) => {
  out.push({ id, desc, expected, observed, pass });
  if (!pass) fails++;
  console.log(`${pass ? 'APROVADO ' : 'REPROVADO'} ${id} ${desc} | esperado: ${expected} | obtido: ${observed}`);
};
const denied = (s) => s === 403 || s === 404;
const codes = (...rs) => rs.map((r) => r.status).join('/');

// ---------- Contas ----------
const admin = await login('ana.souza@clinicalstudypb.test', process.env.ADMIN_PASSWORD);
const P1 = await login('marina.costa@clinicalstudypb.test', DEMO);
const RAFAEL = await login('rafael.lima@clinicalstudypb.test', DEMO);
const accounts = {};
async function newAccount(key, name, role) {
  const email = `contqa.${key}.${suffix}@example.test`;
  const a = await must('POST', '/users', admin.token, { name: `${name} ${suffix}`, email, phone: '83999990000', role, password: PASS });
  accounts[key] = { id: a.id, name: a.name, email, role };
  return accounts[key];
}
for (const [k, nm, role] of [
  ['c1', 'Coordenador CONT A', 'Coordenador'], ['c2', 'Coordenador CONT B', 'Coordenador'],
  ['c3', 'Coordenador CONT sem vínculo', 'Coordenador'], ['cinativo', 'Coordenador CONT inativo', 'Coordenador'],
  ['p2', 'Pesquisador CONT sem vínculo', 'Pesquisador'],
]) await newAccount(k, nm, role);
const partKeys = ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'e1', 'e2', 'f1', 'x1'];
for (const k of partKeys) await newAccount(k, `Participante CONT ${k.toUpperCase()}`, 'Participante');
const T = {};
for (const k of ['c1', 'c2', 'c3', 'cinativo', 'p2', 'a1', 'a2', 'b1']) T[k] = (await login(accounts[k].email, PASS)).token;

// ---------- Estudos ----------
async function newStudy(label) {
  const s = await must('POST', '/studies', P1.token, {
    title: `S4-CONT-QA-01 ${label} ${suffix}`, objective: 'Massa fictícia da S4-CONT-QA-01.',
    startDate: '2020-01-01', endDate: '2099-12-31', participantLimit: 20, participantsLinked: 0,
  });
  const inclusion = await must('POST', `/studies/${s.id}/criteria`, P1.token, { type: 'Inclusão', description: 'Ter entre 18 e 65 anos (fictício).', active: true });
  const exclusion = await must('POST', `/studies/${s.id}/criteria`, P1.token, { type: 'Exclusão', description: 'Participar de outro estudo (fictício).', active: true });
  const planned = []; const activities = [];
  for (const [i, name] of ['Consulta inicial', 'Retorno'].entries()) {
    const v = await must('POST', `/studies/${s.id}/visits`, P1.token, { name, order: i + 1, intervalDays: i === 0 ? null : 14, description: null });
    activities.push(await must('POST', `/studies/${s.id}/visits/${v.id}/activities`, P1.token, { name: 'Pressão arterial', type: 'Exame', description: null }));
    planned.push(v);
  }
  return { id: s.id, code: s.code, title: s.title, inclusion, exclusion, planned, activities };
}
const phase = (s, status, token = P1.token) => call('PATCH', `/studies/${s.id}/status`, token, { status });
const link = (s, coordId, expected) => call('PUT', `/studies/${s.id}/coordinators/${coordId}${expected ? `?expectedCoordinatorId=${expected}` : ''}`, admin.token);
const linkOf = async (s) => (await call('GET', `/studies/${s.id}/coordinators`, admin.token)).body?.coordinator?.id ?? null;

async function include(s, acc, coordToken) {
  const cand = await must('POST', `/studies/${s.id}/candidates`, coordToken, { id_usuario: acc.id, name: acc.name, email: acc.email });
  await must('POST', `/studies/${s.id}/candidates/${cand.id}/eligibility-assessments`, coordToken, {
    evaluations: [{ criterionId: s.inclusion.id, result: 'Atende' }, { criterionId: s.exclusion.id, result: 'Não atende' }],
  });
  await must('POST', `/studies/${s.id}/candidates/${cand.id}/consents`, coordToken, { status: 'Registrado', termVersion: 'termo-contqa-v1' });
  const inc = await must('POST', `/studies/${s.id}/candidates/${cand.id}/include`, coordToken);
  return { candidateId: cand.id, participationId: inc.participationId };
}
const schedule = (s, token, p, at, idx = 0) => call('POST', `/studies/${s.id}/scheduled-visits`, token, { participationId: p.participationId, plannedVisitId: s.planned[idx].id, scheduledAt: at });
const setStatus = (s, token, visitId, body) => call('PATCH', `/studies/${s.id}/scheduled-visits/${visitId}/status`, token, body);

const A = await newStudy('A'); const B = await newStudy('B');
const E = await newStudy('E execução'); const F = await newStudy('F encerrado'); const G = await newStudy('G planejamento');
const H1 = await newStudy('H1 compartilhado'); const H2 = await newStudy('H2 compartilhado');
for (const s of [A, B, E, F, H1, H2]) await must('PATCH', `/studies/${s.id}/status`, P1.token, { status: 'recrutamento' });

// ---------- Vínculos (V1/V2) ----------
const gPlan = await link(G, accounts.c1.id);
rec('R-01', 'Admin vincula Coordenador em estudo em planejamento (V2)', '200', `${gPlan.status}`, gPlan.status === 200);
const la = await link(A, accounts.c1.id); const lb = await link(B, accounts.c2.id);
await link(E, accounts.c1.id); await link(F, accounts.c1.id);
rec('SETUP', 'A e B do mesmo Pesquisador, em recrutamento, C1→A e C2→B', '200/200', codes(la, lb), la.status === 200 && lb.status === 200);

// Cenário 1: mesmo Coordenador em H1 e H2.
const h1 = await link(H1, RAFAEL.id, 'none'); const h2 = await link(H2, RAFAEL.id, 'none');
const rafList = (await call('GET', '/studies', RAFAEL.token)).body ?? [];
const rafIds = rafList.map((s) => s.id);
rec('CT-01', 'Mesmo Coordenador vinculado a H1 e H2', '200/200 e os dois na lista', `${codes(h1, h2)}; H1=${rafIds.includes(H1.id)} H2=${rafIds.includes(H2.id)}`,
  h1.status === 200 && h2.status === 200 && rafIds.includes(H1.id) && rafIds.includes(H2.id));

// Cenário 2: substituição só em H1.
const sub = await link(H1, accounts.c3.id, RAFAEL.id);
const afterSub = [await linkOf(H1), await linkOf(H2)];
rec('CT-02', 'Admin substitui o Coordenador só em H1', '200; H1=C3, H2=Rafael', `${sub.status}; H1=${afterSub[0] === accounts.c3.id ? 'C3' : afterSub[0]} H2=${afterSub[1] === RAFAEL.id ? 'Rafael' : afterSub[1]}`,
  sub.status === 200 && afterSub[0] === accounts.c3.id && afterSub[1] === RAFAEL.id);

// Cenário 3: duas atribuições concorrentes.
const [k1, k2] = await Promise.all([link(H1, RAFAEL.id, accounts.c3.id), link(H1, accounts.c2.id, accounts.c3.id)]);
const winner = await linkOf(H1);
const okConc = [k1.status, k2.status].sort().join('/') === '200/409' && (winner === (k1.status === 200 ? RAFAEL.id : accounts.c2.id));
rec('CT-03', 'Duas substituições simultâneas em H1 com o mesmo expectedCoordinatorId', 'uma 200 e outra 409; vale a vencedora', `${codes(k1, k2)}; vínculo=${winner === RAFAEL.id ? 'Rafael' : winner === accounts.c2.id ? 'C2' : winner}`, okConc);

// Cenário 4: substituições que falham mantêm o vínculo anterior.
await must('PATCH', `/users/${accounts.cinativo.id}`, admin.token, { status: 'Inativo' });
const before4 = await linkOf(H1);
const f1 = await link(H1, accounts.cinativo.id, before4);
const f2 = await link(H1, accounts.c3.id, accounts.c1.id); // expected errado
const f3 = await link(H1, accounts.p2.id, before4);       // não é Coordenador
const f4 = await link(H1, accounts.c3.id, 'xyz');         // expected inválido
const f5 = await link(H1, accounts.c3.id, 'none');        // já há vínculo
const after4 = await linkOf(H1);
rec('CT-04', 'Substituição falha (inativo, expected errado, não Coordenador, expected inválido, none com vínculo)', '400/409/400/400/409 e vínculo inalterado',
  `${codes(f1, f2, f3, f4, f5)}; inalterado=${after4 === before4}`,
  f1.status === 400 && f2.status === 409 && f3.status === 400 && f4.status === 400 && f5.status === 409 && after4 === before4);

// ---------- Participantes e visitas em A, B, E, F ----------
const pa = {}; const pb = {}; const pe = {}; const pf = {};
for (const k of ['a1', 'a2', 'a3', 'a4']) pa[k] = await include(A, accounts[k], T.c1);
for (const k of ['b1', 'b2']) pb[k] = await include(B, accounts[k], T.c2);
for (const k of ['e1', 'e2']) pe[k] = await include(E, accounts[k], T.c1);
pf.f1 = await include(F, accounts.f1, T.c1);
const vis = {};
vis.a1 = (await schedule(A, T.c1, pa.a1, daysFromNow(6))).body;   // pedido de remarcação (cenário 17)
vis.a3 = (await schedule(A, T.c1, pa.a3, minutesFromNow(-5))).body; // realizada, RF14
await setStatus(A, T.c1, vis.a3.id, { status: 'Realizada', realizedAt: minutesFromNow(-4) });
vis.b1 = (await schedule(B, T.c2, pb.b1, daysFromNow(6))).body;
vis.b1r = (await schedule(B, T.c2, pb.b2, minutesFromNow(-5))).body;
await setStatus(B, T.c2, vis.b1r.id, { status: 'Realizada', realizedAt: minutesFromNow(-4) });
vis.f1 = (await schedule(F, T.c1, pf.f1, daysFromNow(4))).body;
// Pedidos pendentes em B (para o cenário 16) e em A (para o critério 3).
const rqB = await must('POST', `/me/visits/${vis.b1.id}/reschedule-requests`, T.b1, { reason: 'Conflito de agenda (fictício).', suggestedDate: dateOnly(9) });
const wqB = await must('POST', `/me/participations/${pb.b1.participationId}/withdrawal-requests`, T.b1, { reason: 'Mudança de cidade (fictício).' });
const wqA2 = await must('POST', `/me/participations/${pa.a2.participationId}/withdrawal-requests`, T.a2, { reason: 'Indisponibilidade (fictício).' });

// Fases de E (execução) e F (encerrado).
const pe1 = await phase(E, 'execução');
const pf1 = await phase(F, 'execução'); const pf2 = await phase(F, 'encerrado');
rec('SETUP-F', 'E em execução; F em execução e depois encerrado', '200/200/200', codes(pe1, pf1, pf2), [pe1, pf1, pf2].every((r) => r.status === 200));

// ---------- Cenários 5–8: isolamento do Coordenador ----------
const gA = await call('GET', `/studies/${A.id}`, T.c1);
const crA = await call('GET', `/studies/${A.id}/criteria`, T.c1);
const vvA = await call('GET', `/studies/${A.id}/visits`, T.c1);
rec('CT-05', 'C1 consulta detalhes, critérios e visitas previstas de A', '200/200/200', codes(gA, crA, vvA), [gA, crA, vvA].every((r) => r.status === 200));

const lists = {
  studies: (await call('GET', '/studies', T.c1)).body ?? [],
  recruit: (await call('GET', '/studies/disponiveis-recrutamento', T.c1)).body ?? [],
  follow: (await call('GET', '/studies/acompanhamento', T.c1)).body ?? [],
};
const ids = (l) => (Array.isArray(l) ? l : l.items ?? l.data ?? []).map((s) => s.id);
const anyB = Object.values(lists).some((l) => ids(l).includes(B.id));
rec('CT-06', 'Listas de C1 (/studies, recrutamento, acompanhamento) não trazem B', 'B ausente; A presente', `B presente=${anyB}; A em /studies=${ids(lists.studies).includes(A.id)}`, !anyB && ids(lists.studies).includes(A.id));

const auditsBefore = await n('SELECT count(*)::int AS n FROM auditoria');
const candBBefore = await n('SELECT count(*)::int AS n FROM candidatos WHERE id_estudo = $1', [B.id]);
const forced = {
  detalhe: await call('GET', `/studies/${B.id}`, T.c1),
  criterios: await call('GET', `/studies/${B.id}/criteria`, T.c1),
  visitas: await call('GET', `/studies/${B.id}/visits`, T.c1),
  candidatos: await call('GET', `/studies/${B.id}/candidates`, T.c1),
  cadastroRF08: await call('POST', `/studies/${B.id}/candidates`, T.c1, { id_usuario: accounts.x1.id, name: accounts.x1.name, email: accounts.x1.email }),
  participantes: await call('GET', `/studies/${B.id}/participants`, T.c1),
  historico: await call('GET', `/studies/${B.id}/participants/${pb.b1.participationId}/history`, T.c1),
  agendaRF12: await call('POST', `/studies/${B.id}/scheduled-visits`, T.c1, { participationId: pb.b2.participationId, plannedVisitId: B.planned[1].id, scheduledAt: daysFromNow(10) }),
  situacaoRF13: await call('PATCH', `/studies/${B.id}/scheduled-visits/${vis.b1.id}/status`, T.c1, { status: 'Cancelada' }),
  retiradaRF16: await call('POST', `/studies/${B.id}/participants/${pb.b2.participationId}/withdrawal`, T.c1, { withdrawalDate: today, reason: 'Teste de isolamento.' }),
  dashboard: await call('GET', `/studies/${B.id}/dashboard`, T.c1),
  relatorio: await call('GET', `/studies/${B.id}/report`, T.c1),
  pedidos: await call('GET', `/studies/${B.id}/reschedule-requests`, T.c1),
  // Recurso de B usado dentro de A
  histBemA: await call('GET', `/studies/${A.id}/participants/${pb.b1.participationId}/history`, T.c1),
  agendaBemA: await call('POST', `/studies/${A.id}/scheduled-visits`, T.c1, { participationId: pb.b2.participationId, plannedVisitId: A.planned[0].id, scheduledAt: daysFromNow(10) }),
  situacaoBemA: await call('PATCH', `/studies/${A.id}/scheduled-visits/${vis.b1.id}/status`, T.c1, { status: 'Cancelada' }),
  retiradaBemA: await call('POST', `/studies/${A.id}/participants/${pb.b2.participationId}/withdrawal`, T.c1, { withdrawalDate: today, reason: 'Teste de isolamento.' }),
  avaliacaoBemA: await call('POST', `/studies/${A.id}/candidates/${pb.b2.candidateId}/eligibility-assessments`, T.c1, { evaluations: [{ criterionId: A.inclusion.id, result: 'Atende' }] }),
};
const auditsAfter = await n('SELECT count(*)::int AS n FROM auditoria');
const candBAfter = await n('SELECT count(*)::int AS n FROM candidatos WHERE id_estudo = $1', [B.id]);
const b1Visit = (await q('SELECT status FROM visitas WHERE id_visita = $1', [vis.b1.id]))[0].status;
const b2Part = (await q('SELECT status FROM participacoes_estudo WHERE id_participacao = $1', [pb.b2.participationId]))[0].status;
const notDenied = Object.entries(forced).filter(([, r]) => !denied(r.status) && r.status !== 400).map(([k, r]) => `${k}=${r.status}`);
const leaks = Object.entries(forced).filter(([, r]) => JSON.stringify(r.body ?? '').includes(B.title) || JSON.stringify(r.body ?? '').includes(accounts.b1.email)).map(([k]) => k);
rec('CT-07', 'C1 força o ID de B na API e usa recursos de B dentro de A (18 chamadas)', '403/404 (ou 400) em todas, sem dados de B e sem gravação',
  `${Object.entries(forced).map(([k, r]) => `${k}=${r.status}`).join(', ')}; vazamento=${leaks.join(',') || 'nenhum'}; auditoria +${auditsAfter - auditsBefore}; candidatos B +${candBAfter - candBBefore}; visita B=${b1Visit}; participação B2=${b2Part}`,
  notDenied.length === 0 && leaks.length === 0 && auditsAfter === auditsBefore && candBAfter === candBBefore && b1Visit === 'Agendada' && b2Part === 'Ativo');

const critCount = await n('SELECT count(*)::int AS n FROM criterios_elegibilidade WHERE id_estudo = $1', [A.id]);
const prot = {
  criterio: await call('POST', `/studies/${A.id}/criteria`, T.c1, { type: 'Inclusão', description: 'Tentativa do Coordenador.', active: true }),
  editaCriterio: await call('PATCH', `/studies/${A.id}/criteria/${A.inclusion.id}`, T.c1, { description: 'Alterado pelo Coordenador.' }),
  visita: await call('POST', `/studies/${A.id}/visits`, T.c1, { name: 'Extra', order: 9, intervalDays: 30, description: null }),
  editaVisita: await call('PATCH', `/studies/${A.id}/visits/${A.planned[0].id}`, T.c1, { name: 'Alterada' }),
  atividade: await call('POST', `/studies/${A.id}/visits/${A.planned[0].id}/activities`, T.c1, { name: 'X', type: 'Exame', description: null }),
  fase: await phase(A, 'execução', T.c1),
  criaEstudo: await call('POST', '/studies', T.c1, { title: 'Coord cria', objective: 'x', startDate: '2020-01-01', endDate: '2099-12-31', participantLimit: 1, participantsLinked: 0 }),
};
const critCount2 = await n('SELECT count(*)::int AS n FROM criterios_elegibilidade WHERE id_estudo = $1', [A.id]);
const aStatus = (await q('SELECT status FROM estudos WHERE id_estudo = $1', [A.id]))[0].status;
rec('CT-08', 'C1 tenta editar o protocolo de A (critério, visita, atividade, fase, novo estudo)', '403 em todas e nada alterado',
  `${Object.entries(prot).map(([k, r]) => `${k}=${r.status}`).join(', ')}; critérios ${critCount}->${critCount2}; fase=${aStatus}`,
  Object.values(prot).every((r) => denied(r.status)) && critCount === critCount2 && aStatus === 'recrutamento');

// Cenário 9: C1 cadastra candidato em A.
const c9 = await call('POST', `/studies/${A.id}/candidates`, T.c1, { id_usuario: accounts.a5.id, name: accounts.a5.name, email: accounts.a5.email });
rec('CT-09', 'C1 cadastra candidato em A durante recrutamento (RF08)', '201', `${c9.status}`, c9.status === 201);

// Cenário 10: Pesquisador proprietário tenta RF08–RF11 em A.
const candA = await n('SELECT count(*)::int AS n FROM candidatos WHERE id_estudo = $1', [A.id]);
const evA = await n('SELECT count(*)::int AS n FROM avaliacoes_elegibilidade');
const csA = await n('SELECT count(*)::int AS n FROM consentimentos');
const partA = await n('SELECT count(*)::int AS n FROM participacoes_estudo p JOIN candidatos c USING (id_candidato) WHERE c.id_estudo = $1', [A.id]);
const p10 = {
  RF08: await call('POST', `/studies/${A.id}/candidates`, P1.token, { id_usuario: accounts.x1.id, name: accounts.x1.name, email: accounts.x1.email }),
  RF08lista: await call('GET', `/studies/${A.id}/candidates`, P1.token),
  RF09: await call('POST', `/studies/${A.id}/candidates/${c9.body?.id}/eligibility-assessments`, P1.token, { evaluations: [{ criterionId: A.inclusion.id, result: 'Atende' }, { criterionId: A.exclusion.id, result: 'Não atende' }] }),
  RF10: await call('POST', `/studies/${A.id}/candidates/${c9.body?.id}/consents`, P1.token, { status: 'Registrado', termVersion: 'x' }),
  RF11: await call('POST', `/studies/${A.id}/candidates/${c9.body?.id}/include`, P1.token),
};
const after10 = [await n('SELECT count(*)::int AS n FROM candidatos WHERE id_estudo = $1', [A.id]), await n('SELECT count(*)::int AS n FROM avaliacoes_elegibilidade'), await n('SELECT count(*)::int AS n FROM consentimentos'), await n('SELECT count(*)::int AS n FROM participacoes_estudo p JOIN candidatos c USING (id_candidato) WHERE c.id_estudo = $1', [A.id])];
rec('CT-10', 'Pesquisador proprietário tenta RF08–RF11 em A', '403 em todas e nenhuma gravação',
  `${Object.entries(p10).map(([k, r]) => `${k}=${r.status}`).join(', ')}; contagens inalteradas=${JSON.stringify([candA, evA, csA, partA]) === JSON.stringify(after10)}`,
  Object.values(p10).every((r) => denied(r.status)) && JSON.stringify([candA, evA, csA, partA]) === JSON.stringify(after10));

// Cenários 11 e 12: RF14.
const r12 = await call('POST', `/studies/${A.id}/scheduled-visits/${vis.a3.id}/results`, T.c1, { activityId: A.activities[0].id, value: '120/80', unit: 'mmHg' });
const r11 = await call('POST', `/studies/${A.id}/scheduled-visits/${vis.a3.id}/results`, P1.token, { activityId: A.activities[0].id, value: '120/80', unit: 'mmHg' });
const resCount = await n('SELECT count(*)::int AS n FROM resultados_avaliacao WHERE id_visita = $1', [vis.a3.id]);
rec('CT-11', 'Pesquisador registra resultado RF14 em A', '201', `${r11.status}`, r11.status === 201);
rec('CT-12', 'C1 tenta registrar RF14 em A (antes do Pesquisador)', '403 e só um resultado gravado', `${r12.status}; resultados=${resCount}`, r12.status === 403 && resCount === 1);
const r14B = await call('POST', `/studies/${B.id}/scheduled-visits/${vis.b1r.id}/results`, T.p2, { activityId: B.activities[0].id, value: '1', unit: null });
rec('R-02', 'Pesquisador sem vínculo tenta RF14 em B', '403/404', `${r14B.status}`, denied(r14B.status));

// Cenário 13: Pesquisador sem vínculo com A.
const p13 = {
  detalhe: await call('GET', `/studies/${A.id}`, T.p2), criterios: await call('GET', `/studies/${A.id}/criteria`, T.p2),
  visitas: await call('GET', `/studies/${A.id}/visits`, T.p2), participantes: await call('GET', `/studies/${A.id}/participants`, T.p2),
  historico: await call('GET', `/studies/${A.id}/participants/${pa.a1.participationId}/history`, T.p2),
  agenda: await call('GET', `/studies/${A.id}/scheduled-visits`, T.p2), dashboard: await call('GET', `/studies/${A.id}/dashboard`, T.p2),
  relatorio: await call('GET', `/studies/${A.id}/report`, T.p2),
  retirada: await call('POST', `/studies/${A.id}/participants/${pa.a4.participationId}/withdrawal`, T.p2, { withdrawalDate: today, reason: 'x' }),
};
const p2List = ids((await call('GET', '/studies', T.p2)).body ?? []);
rec('CT-13', 'Pesquisador sem vínculo acessa A', '403/404 em todas; A fora da lista', `${Object.entries(p13).map(([k, r]) => `${k}=${r.status}`).join(', ')}; A na lista=${p2List.includes(A.id)}`,
  Object.values(p13).every((r) => denied(r.status)) && !p2List.includes(A.id));

// Cenário 14: consultas restritas a A.
const both = {};
for (const [who, tk] of [['C1', T.c1], ['P1', P1.token]]) {
  both[who] = {
    historico: await call('GET', `/studies/${A.id}/participants/${pa.a1.participationId}/history`, tk),
    dashboard: await call('GET', `/studies/${A.id}/dashboard`, tk),
    relatorio: await call('GET', `/studies/${A.id}/report`, tk),
    participantes: await call('GET', `/studies/${A.id}/participants`, tk),
  };
}
const bodyA = JSON.stringify([both.C1.relatorio.body, both.C1.participantes.body, both.P1.relatorio.body, both.P1.participantes.body]);
const leak14 = [accounts.b1.email, accounts.b2.email, accounts.b1.name, accounts.e1.name].filter((x) => bodyA.includes(x));
const ownA = [accounts.a1.name, accounts.a3.name].every((x) => bodyA.includes(x));
rec('CT-14', 'C1 e Pesquisador consultam histórico, dashboard, relatório e participantes de A', '200 em todas, só dados de A',
  `C1=${codes(...Object.values(both.C1))}; P1=${codes(...Object.values(both.P1))}; dados de outros estudos=${leak14.length ? leak14.length : 'nenhum'}; participantes de A presentes=${ownA}`,
  [...Object.values(both.C1), ...Object.values(both.P1)].every((r) => r.status === 200) && leak14.length === 0 && ownA);

// Cenário 16: C1 tenta processar pedidos de B.
const d16 = {
  remarcacaoB: await call('PATCH', `/studies/${B.id}/reschedule-requests/${rqB.requestId ?? rqB.id}`, T.c1, { status: 'Aceita' }),
  remarcacaoBviaA: await call('PATCH', `/studies/${A.id}/reschedule-requests/${rqB.requestId ?? rqB.id}`, T.c1, { status: 'Aceita' }),
  retiradaB: await call('PUT', `/studies/${B.id}/withdrawal-requests/${wqB.requestId}/completion`, T.c1),
  retiradaBviaA: await call('PUT', `/studies/${A.id}/withdrawal-requests/${wqB.requestId}/completion`, T.c1),
  listaRetiradasB: await call('GET', `/studies/${B.id}/withdrawal-requests`, T.c1),
};
const rqBstate = (await q('SELECT status FROM solicitacoes_visita WHERE id_solicitacao = $1', [rqB.requestId ?? rqB.id]))[0]?.status;
const wqBstate = (await q("SELECT CASE WHEN processada_em IS NULL THEN 'Pendente' ELSE 'Efetivada' END AS status FROM solicitacoes_retirada WHERE id_solicitacao = $1", [wqB.requestId]))[0]?.status;
rec('CT-16', 'C1 tenta processar pedidos de remarcação e retirada de B (direto e via A)', '403/404 e pedidos continuam pendentes',
  `${Object.entries(d16).map(([k, r]) => `${k}=${r.status}`).join(', ')}; remarcação=${rqBstate}; retirada=${wqBstate}`,
  Object.values(d16).every((r) => denied(r.status)) && rqBstate === 'Pendente' && wqBstate === 'Pendente');

// Critério 3: Pesquisador proprietário faz RF16, mas não decide RF19 nem efetiva RF20.
const rqA1 = await must('POST', `/me/visits/${vis.a1.id}/reschedule-requests`, T.a1, { reason: 'Viagem (fictício).', suggestedDate: dateOnly(11) });
const rqA1id = rqA1.requestId ?? rqA1.id;
const ac3 = {
  RF19: await call('PATCH', `/studies/${A.id}/reschedule-requests/${rqA1id}`, P1.token, { status: 'Aceita' }),
  RF20: await call('PUT', `/studies/${A.id}/withdrawal-requests/${wqA2.requestId}/completion`, P1.token),
  RF16: await call('POST', `/studies/${A.id}/participants/${pa.a4.participationId}/withdrawal`, P1.token, { withdrawalDate: today, reason: 'Retirada direta pelo Pesquisador (S4-CONT-QA-01).' }),
};
const ac3state = [(await q('SELECT status FROM solicitacoes_visita WHERE id_solicitacao = $1', [rqA1id]))[0]?.status, (await q("SELECT CASE WHEN processada_em IS NULL THEN 'Pendente' ELSE 'Efetivada' END AS status FROM solicitacoes_retirada WHERE id_solicitacao = $1", [wqA2.requestId]))[0]?.status,
  (await q('SELECT status FROM participacoes_estudo WHERE id_participacao = $1', [pa.a4.participationId]))[0]?.status];
rec('AC-03', 'Pesquisador proprietário: RF19, RF20 e retirada direta RF16 em A', 'RF19 403, RF20 403, RF16 201; pedidos pendentes; A4 Retirado',
  `RF19=${ac3.RF19.status} RF20=${ac3.RF20.status} RF16=${ac3.RF16.status}; remarcação=${ac3state[0]} retirada=${ac3state[1]} A4=${ac3state[2]}`,
  ac3.RF19.status === 403 && ac3.RF20.status === 403 && (ac3.RF16.status === 201 || ac3.RF16.status === 200) && ac3state[0] === 'Pendente' && ac3state[1] === 'Pendente' && ac3state[2] === 'Retirado');

// Cenário 17: C1 processa pedidos de participantes de A e o app (API /me) mostra a atualização.
const d17a = await call('PATCH', `/studies/${A.id}/reschedule-requests/${rqA1id}`, T.c1, { status: 'Aceita' });
const d17b = await call('PUT', `/studies/${A.id}/withdrawal-requests/${wqA2.requestId}/completion`, T.c1);
const meA1 = (await call('GET', '/me/visits?scope=upcoming', T.a1)).body;
const meA1v = (Array.isArray(meA1) ? meA1 : meA1?.items ?? []).find((v) => (v.id ?? v.scheduledVisitId) === vis.a1.id);
const meA2 = (await call('GET', '/me/studies', T.a2)).body;
const a2Part = (await q('SELECT status FROM participacoes_estudo WHERE id_participacao = $1', [pa.a2.participationId]))[0].status;
const newDate = (await q(`SELECT (data_agendada AT TIME ZONE 'America/Sao_Paulo')::date::text AS d FROM visitas WHERE id_visita = $1`, [vis.a1.id]))[0].d;
rec('CT-17', 'Participante de A pede remarcação e retirada; C1 processa; /me reflete', '200/200; visita na nova data; participação Retirado',
  `${codes(d17a, d17b)}; data=${newDate} (pedida ${dateOnly(11)}); /me/visits mostra=${meA1v ? (meA1v.scheduledAt ?? meA1v.date ?? '').slice(0, 10) : 'não achou'}; A2=${a2Part}; /me/studies=${JSON.stringify(meA2).includes('Retirado')}`,
  d17a.status === 200 && d17b.status === 200 && newDate === dateOnly(11) && (meA1v?.scheduledAt ?? '').slice(0, 10) === dateOnly(11) && a2Part === 'Retirado');

// ---------- Critério 4 e V4: execução ----------
const fol = ids((await call('GET', '/studies/acompanhamento', T.c1)).body ?? []);
const rcr = ids((await call('GET', '/studies/disponiveis-recrutamento', T.c1)).body ?? []);
rec('AC-04', 'E em execução: aparece no acompanhamento e não no recrutamento', 'acompanhamento=sim, recrutamento=não', `acompanhamento=${fol.includes(E.id)} recrutamento=${rcr.includes(E.id)}; A em ambos=${fol.includes(A.id)}/${rcr.includes(A.id)}`,
  fol.includes(E.id) && !rcr.includes(E.id) && fol.includes(A.id) && rcr.includes(A.id));
const ex = {
  agendaC1: await schedule(E, T.c1, pe.e1, minutesFromNow(-5)),
  agendaP1: await schedule(E, P1.token, pe.e2, daysFromNow(7)),
};
ex.situacaoC1 = await setStatus(E, T.c1, ex.agendaC1.body?.id, { status: 'Realizada', realizedAt: minutesFromNow(-4) });
ex.situacaoP1 = await setStatus(E, P1.token, ex.agendaP1.body?.id, { status: 'Cancelada' });
ex.retiradaP1 = await call('POST', `/studies/${E.id}/participants/${pe.e2.participationId}/withdrawal`, P1.token, { withdrawalDate: today, reason: 'Retirada direta em execução.' });
ex.RF08 = await call('POST', `/studies/${E.id}/candidates`, T.c1, { id_usuario: accounts.x1.id, name: accounts.x1.name, email: accounts.x1.email });
ex.dashboard = await call('GET', `/studies/${E.id}/dashboard`, T.c1);
ex.relatorio = await call('GET', `/studies/${E.id}/report`, T.c1);
rec('V4-EXEC', 'Execução: RF12/RF13 por C1 e Pesquisador, RF16 pelo Pesquisador, RF08 bloqueado, painel e relatório',
  'agenda 201/201, situação 200/200, RF16 201, RF08 negado, 200/200', Object.entries(ex).map(([k, r]) => `${k}=${r.status}`).join(', '),
  ex.agendaC1.status === 201 && ex.agendaP1.status === 201 && ex.situacaoC1.status === 200 && ex.situacaoP1.status === 200 && [200, 201].includes(ex.retiradaP1.status) && ex.RF08.status >= 400 && ex.dashboard.status === 200 && ex.relatorio.status === 200);

// ---------- V4: planejamento (G) ----------
const pl = {
  detalhe: await call('GET', `/studies/${G.id}`, T.c1), criterios: await call('GET', `/studies/${G.id}/criteria`, T.c1), visitas: await call('GET', `/studies/${G.id}/visits`, T.c1),
  RF08: await call('POST', `/studies/${G.id}/candidates`, T.c1, { id_usuario: accounts.x1.id, name: accounts.x1.name, email: accounts.x1.email }),
  participantes: await call('GET', `/studies/${G.id}/participants`, T.c1), dashboard: await call('GET', `/studies/${G.id}/dashboard`, T.c1),
  relatorio: await call('GET', `/studies/${G.id}/report`, T.c1),
};
rec('V4-PLAN', 'Planejamento: C1 consulta detalhes/critérios/visitas; RF08, participantes, painel e relatório negados', '200/200/200 e demais >=400',
  `${Object.entries(pl).map(([k, r]) => `${k}=${r.status}`).join(', ')}; G no acompanhamento=${fol.includes(G.id)}`,
  pl.detalhe.status === 200 && pl.criterios.status === 200 && pl.visitas.status === 200 && [pl.RF08, pl.participantes, pl.dashboard, pl.relatorio].every((r) => r.status >= 400) && !fol.includes(G.id));

// ---------- V4: encerrado (F) ----------
const fBefore = (await q('SELECT status FROM visitas WHERE id_visita = $1', [vis.f1.id]))[0].status;
const en = {
  detalhe: await call('GET', `/studies/${F.id}`, T.c1), participantes: await call('GET', `/studies/${F.id}/participants`, T.c1),
  historico: await call('GET', `/studies/${F.id}/participants/${pf.f1.participationId}/history`, T.c1),
  dashboard: await call('GET', `/studies/${F.id}/dashboard`, T.c1), relatorio: await call('GET', `/studies/${F.id}/report`, T.c1),
  pedidos: await call('GET', `/studies/${F.id}/withdrawal-requests`, T.c1),
  agendaRF12: await schedule(F, T.c1, pf.f1, daysFromNow(9)),
  situacaoRF13: await setStatus(F, T.c1, vis.f1.id, { status: 'Cancelada' }),
  retiradaRF16: await call('POST', `/studies/${F.id}/participants/${pf.f1.participationId}/withdrawal`, T.c1, { withdrawalDate: today, reason: 'x' }),
};
const fAfter = (await q('SELECT status FROM visitas WHERE id_visita = $1', [vis.f1.id]))[0].status;
const f1Part = (await q('SELECT status FROM participacoes_estudo WHERE id_participacao = $1', [pf.f1.participationId]))[0].status;
rec('V4-ENC', 'Encerrado: consultas liberadas; RF12, RF13 e RF16 negados sem alterar dados', 'consultas 200; escritas >=400; visita e participação inalteradas',
  `${Object.entries(en).map(([k, r]) => `${k}=${r.status}`).join(', ')}; visita ${fBefore}->${fAfter}; F1=${f1Part}`,
  ['detalhe', 'participantes', 'historico', 'dashboard', 'relatorio', 'pedidos'].every((k) => en[k].status === 200) && ['agendaRF12', 'situacaoRF13', 'retiradaRF16'].every((k) => en[k].status >= 400) && fBefore === fAfter && f1Part === 'Ativo');

// ---------- Admin e Coordenador sem vínculo ----------
const adm = await call('GET', '/admin/studies', admin.token);
const admA = (adm.body ?? []).find((s) => s.id === A.id); const admG = (adm.body ?? []).find((s) => s.id === G.id);
const admNo = await call('GET', '/admin/studies', T.c1);
rec('R-03', 'Admin lista estudos com o Coordenador; Coordenador não acessa /admin/studies', '200 com C1 em A; 403', `${adm.status}; A→${admA?.coordinator?.id === accounts.c1.id ? 'C1' : admA?.coordinator?.id}; G→${admG?.coordinator?.id === accounts.c1.id ? 'C1' : admG?.coordinator?.id}; coord=${admNo.status}`,
  adm.status === 200 && admA?.coordinator?.id === accounts.c1.id && admNo.status === 403);
const c3l = [(await call('GET', '/studies', T.c3)).body, (await call('GET', '/studies/disponiveis-recrutamento', T.c3)).body, (await call('GET', '/studies/acompanhamento', T.c3)).body].map((l) => ids(l ?? []));
// C3 ganhou H1 só se ainda for o vencedor; aqui medimos a lista de Coordenador realmente sem vínculo.
const cNo = await newAccount('c4', 'Coordenador CONT sem vínculo 2', 'Coordenador');
const T4 = (await login(cNo.email, PASS)).token;
const c4l = [(await call('GET', '/studies', T4)).body, (await call('GET', '/studies/disponiveis-recrutamento', T4)).body, (await call('GET', '/studies/acompanhamento', T4)).body].map((l) => ids(l ?? []).length);
rec('R-04', 'Coordenador sem nenhum vínculo recebe listas vazias', '0/0/0', c4l.join('/'), c4l.every((x) => x === 0));

// Coordenador inativo que já estava vinculado.
await must('PATCH', `/users/${accounts.cinativo.id}`, admin.token, { status: 'Ativo' });
const Tin = (await login(accounts.cinativo.email, PASS)).token;
await must('PUT', `/studies/${H2.id}/coordinators/${accounts.cinativo.id}?expectedCoordinatorId=${RAFAEL.id}`, admin.token);
await must('PATCH', `/users/${accounts.cinativo.id}`, admin.token, { status: 'Inativo' });
const inA = await call('GET', `/studies/${H2.id}`, Tin);
rec('R-05', 'Coordenador vinculado é inativado com sessão aberta', '401/403/404', `${inA.status}`, inA.status === 401 || denied(inA.status));

// ---------- Cenário 15: revogação com sessão aberta ----------
const before15 = await call('GET', `/studies/${A.id}`, T.c1);
const del = await call('DELETE', `/studies/${A.id}/coordinators?expectedCoordinatorId=${accounts.c1.id}`, admin.token);
const after15 = {
  detalhe: await call('GET', `/studies/${A.id}`, T.c1), participantes: await call('GET', `/studies/${A.id}/participants`, T.c1),
  RF08: await call('POST', `/studies/${A.id}/candidates`, T.c1, { id_usuario: accounts.x1.id, name: accounts.x1.name, email: accounts.x1.email }),
};
const stillE = await call('GET', `/studies/${E.id}`, T.c1); const stillF = await call('GET', `/studies/${F.id}/report`, T.c1);
const listAfter = ids((await call('GET', '/studies', T.c1)).body ?? []);
rec('CT-15', 'Admin remove C1 de A com a sessão de C1 aberta', 'antes 200; DELETE 200; depois 403/404; E e F seguem 200; A fora da lista',
  `antes=${before15.status}; DELETE=${del.status} (coordinator=${JSON.stringify(del.body?.coordinator)}); depois=${codes(...Object.values(after15))}; E=${stillE.status} F=${stillF.status}; A na lista=${listAfter.includes(A.id)}`,
  before15.status === 200 && del.status === 200 && del.body?.coordinator === null && Object.values(after15).every((r) => denied(r.status)) && stillE.status === 200 && stillF.status === 200 && !listAfter.includes(A.id));
// Revincula C1 a A para os testes de interface.
const relink = await link(A, accounts.c1.id, 'none');
rec('R-06', 'Admin revincula C1 a A (expectedCoordinatorId=none)', '200 e acesso volta', `${relink.status}; GET A=${(await call('GET', `/studies/${A.id}`, T.c1)).status}`, relink.status === 200);

await db.end();
writeFileSync(outFile, `${JSON.stringify({
  apiUrl: API, executedAt: new Date().toISOString(), suffix, fails, total: out.length,
  studies: Object.fromEntries(Object.entries({ A, B, E, F, G, H1, H2 }).map(([k, s]) => [k, { id: s.id, code: s.code, title: s.title }])),
  accounts: Object.fromEntries(Object.entries(accounts).map(([k, v]) => [k, { id: v.id, name: v.name, email: v.email, role: v.role }])),
  participations: { A: pa, B: pb, E: pe, F: pf }, requests: { rescheduleB: rqB.requestId ?? rqB.id, withdrawalB: wqB.requestId, rescheduleA1: rqA1id, withdrawalA2: wqA2.requestId },
  results: out,
}, null, 2)}\n`);
console.log(`\nTotal ${out.length}, reprovados ${fails}. Massa ${suffix}.`);
