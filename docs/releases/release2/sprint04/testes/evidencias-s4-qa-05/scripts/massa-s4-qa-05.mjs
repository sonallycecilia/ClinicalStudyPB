// Massa da S4-QA-05, criada só pela API, no formato do "estudo 5" do contrato S4-PO-01 (seção 5).
// Cópia para documentação: a senha das contas de demonstração vem de DEMO_PASSWORD (ver backend/scripts/seed-demo.mjs).
// Uso: API_URL=http://127.0.0.1:PORTA node massa-s4-qa-05.mjs <saida.json> <arquivo-senha-participantes>
// A senha das contas de participante é lida de um arquivo e nunca é impressa.
import { readFileSync, writeFileSync } from 'node:fs';

const API_URL = (process.env.API_URL ?? '').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(API_URL)) throw new Error('API_URL local obrigatória.');
const [outFile, passFile] = process.argv.slice(2);
const PASS = readFileSync(passFile, 'utf8').trim();
const DEMO = {
  R: ['marina.costa@clinicalstudypb.test', process.env.DEMO_PASSWORD],
  C: ['rafael.lima@clinicalstudypb.test', process.env.DEMO_PASSWORD],
  A: ['ana.souza@clinicalstudypb.test', 'Admin123!'],
};

async function call(method, path, token, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${payload?.codigo ?? payload?.code ?? ''} ${JSON.stringify(payload?.mensagem ?? payload?.message ?? '')}`);
  return payload;
}
const login = async (email, password) => (await call('POST', '/auth/login', null, { email, password }));
const minutesFromNow = (m) => new Date(Date.now() + m * 60_000).toISOString();
const daysFromNow = (d, hourUtc = 12) => { const x = new Date(Date.now() + d * 86_400_000); x.setUTCHours(hourUtc, 0, 0, 0); return x.toISOString(); };
const suffix = Date.now().toString(36).slice(-5);

const R = (await login(...DEMO.R)).accessToken;
const coordinator = await login(...DEMO.C);
const C = coordinator.accessToken;
const admin = await login(...DEMO.A);
const A = admin.accessToken;

async function newAccount(key, name, role) {
  const email = `qa05.${key}.${suffix}@example.test`;
  const account = await call('POST', '/users', A, { name: `${name} ${suffix}`, email, phone: '83999990000', role, password: PASS });
  return { id: account.id, name: account.name, email, role };
}

async function newStudy(label, limit, linked) {
  const study = await call('POST', '/studies', R, {
    title: `S4-QA-05 ${label} ${suffix}`,
    objective: 'Massa fictícia da regressão final da Release 2 (S4-QA-05).',
    startDate: '2020-01-01', endDate: '2099-12-31', participantLimit: limit, participantsLinked: linked,
  });
  const inclusion = await call('POST', `/studies/${study.id}/criteria`, R, { type: 'Inclusão', description: 'Ter entre 18 e 65 anos (fictício).', active: true });
  const exclusion = await call('POST', `/studies/${study.id}/criteria`, R, { type: 'Exclusão', description: 'Participar de outro estudo clínico (fictício).', active: true });
  const planned = [];
  for (const [i, name] of ['Consulta inicial', 'Retorno', 'Encerramento'].entries()) {
    const visit = await call('POST', `/studies/${study.id}/visits`, R, { name, order: i + 1, intervalDays: i === 0 ? null : 14 * i, description: null });
    await call('POST', `/studies/${study.id}/visits/${visit.id}/activities`, R, { name: 'Pressão arterial', type: 'Exame', description: null });
    planned.push(visit);
  }
  await call('PATCH', `/studies/${study.id}/status`, R, { status: 'recrutamento' });
  await call('PUT', `/studies/${study.id}/coordinators/${coordinator.user.id}`, A);
  return { id: study.id, code: study.code, title: study.title, limit, linked, inclusion, exclusion, planned };
}

async function addCandidate(study, account, { include, eligible = true }) {
  const candidate = await call('POST', `/studies/${study.id}/candidates`, C, { id_usuario: account.id, name: account.name, email: account.email });
  await call('POST', `/studies/${study.id}/candidates/${candidate.id}/eligibility-assessments`, C, {
    evaluations: [
      { criterionId: study.inclusion.id, result: eligible ? 'Atende' : 'Não atende' },
      { criterionId: study.exclusion.id, result: 'Não atende' },
    ],
  });
  let participationId = null;
  if (eligible) {
    await call('POST', `/studies/${study.id}/candidates/${candidate.id}/consents`, C, { status: 'Registrado', termVersion: 'termo-qa05-v1' });
    if (include) participationId = (await call('POST', `/studies/${study.id}/candidates/${candidate.id}/include`, C)).participationId;
  }
  return { key: account.key, accountId: account.id, email: account.email, candidateId: candidate.id, participationId };
}

const schedule = (study, p, plannedIndex, scheduledAt) => call('POST', `/studies/${study.id}/scheduled-visits`, C, {
  participationId: p.participationId, plannedVisitId: study.planned[plannedIndex].id, scheduledAt,
});
const setStatus = (study, visit, body) => call('PATCH', `/studies/${study.id}/scheduled-visits/${visit.id}/status`, C, body);

// Estudo A: limite 10, contador inicial 0 (a inclusão o leva a 8), 12 candidatos (8 incluídos, 4 inelegíveis).
const A_ = await newStudy('A', 10, 0);
const keysIncluded = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
const keysIneligible = ['i1', 'i2', 'i3', 'i4'];
const accounts = {};
for (const key of [...keysIncluded, ...keysIneligible]) { accounts[key] = await newAccount(key, `Participante QA05 ${key.toUpperCase()}`, 'Participante'); accounts[key].key = key; }
const pa = {};
for (const key of keysIncluded) pa[key] = await addCandidate(A_, accounts[key], { include: true });
for (const key of keysIneligible) pa[key] = await addCandidate(A_, accounts[key], { include: false, eligible: false });

const visits = {};
visits.p1x = await schedule(A_, pa.p1, 0, daysFromNow(5));   // RF19: confirmar, pedir troca, aceitar
visits.p1y = await schedule(A_, pa.p1, 1, daysFromNow(8));   // RF19: pedir troca, recusar
for (const key of ['p3', 'p4', 'p5', 'p6']) {
  visits[key] = await schedule(A_, pa[key], 0, minutesFromNow(-3));
  await setStatus(A_, visits[key], { status: 'Realizada', realizedAt: minutesFromNow(-2) });
}
visits.p7 = await schedule(A_, pa.p7, 0, daysFromNow(3));
await setStatus(A_, visits.p7, { status: 'Cancelada' });
visits.p8 = await schedule(A_, pa.p8, 0, minutesFromNow(-2)); // agendada vencida
// Retirada direta (RF16) de P8, pelo Coordenador.
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
await call('POST', `/studies/${A_.id}/participants/${pa.p8.participationId}/withdrawal`, C, { withdrawalDate: today, reason: 'Retirada direta da massa S4-QA-05 (RF16).' });

// Estudo B: vazio. Estudo C: contador 9 sem participações (ocupação pelo contador).
const B_ = await newStudy('B vazio', 10, 0);
const C_ = await newStudy('C contador', 10, 9);

// Perfis para isolamento: Coordenador e Pesquisador sem relação com os estudos.
const coordOutro = await newAccount('coord2', 'Coordenador QA05 sem vínculo', 'Coordenador');
const pesqOutro = await newAccount('pesq2', 'Pesquisador QA05 outro', 'Pesquisador');

const strip = ({ inclusion, exclusion, planned, ...s }) => ({ ...s, plannedVisitIds: planned.map((p) => p.id) });
writeFileSync(outFile, `${JSON.stringify({
  apiUrl: API_URL, createdAt: new Date().toISOString(), suffix,
  studies: { A: strip(A_), B: strip(B_), C: strip(C_) },
  coordinatorId: coordinator.user.id,
  accounts: Object.fromEntries(Object.entries(accounts).map(([k, v]) => [k, { id: v.id, name: v.name, email: v.email }])),
  participationsA: pa,
  scheduledVisitsA: Object.fromEntries(Object.entries(visits).map(([k, v]) => [k, v.id])),
  isolation: { coordinatorWithoutLink: coordOutro, researcherOther: pesqOutro },
}, null, 2)}\n`);
console.log(`Massa criada: A=${A_.code}, B=${B_.code}, C=${C_.code}`);
