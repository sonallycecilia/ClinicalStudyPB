/**
 * Massa reproduzível para o QA percorrer RF12–RF15 (S4-W1-04).
 *
 * Cria TUDO pela API (não por SQL), com o perfil que faz cada passo no uso real,
 * para que a massa passe pelas mesmas validações e autorizações da interface:
 *   Pesquisador  → estudo, critérios, visitas previstas e atividades, resultados (RF14)
 *   Administrador → vínculo do Coordenador ao estudo e contas dos participantes
 *   Coordenador  → candidatos, elegibilidade, consentimento, inclusão, agenda (RF12) e situação (RF13)
 *
 * Cada execução cria um estudo novo (título com carimbo de data/hora); nada existente é alterado.
 * Pré-requisitos: API no ar, migrations aplicadas e seed de demonstração (contas fictícias).
 *
 * Uso (em backend/):
 *   npm run seed:qa:rf12-rf15
 *   npm run seed:qa:rf12-rf15 -- --execucao        estudo termina em "execução" (em vez de "recrutamento")
 *   npm run seed:qa:rf12-rf15 -- --out massa.json  grava também os identificadores em JSON
 * API_URL (padrão http://localhost:3000). Fora de localhost exige ALLOW_QA_SEED=true.
 */
import { writeFileSync } from 'node:fs';

const API_URL = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const args = process.argv.slice(2);
const toExecution = args.includes('--execucao');
const outIndex = args.indexOf('--out');
const outFile = outIndex >= 0 ? args[outIndex + 1] : null;

if (process.env.NODE_ENV === 'production') throw new Error('Massa de QA não pode ser criada em produção.');
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API_URL) && process.env.ALLOW_QA_SEED !== 'true') {
  throw new Error(`API_URL ${API_URL} não é local. Defina ALLOW_QA_SEED=true para confirmar.`);
}

const DEMO = {
  researcher: { email: 'marina.costa@clinicalstudypb.test', password: 'Demo123!' },
  coordinator: { email: 'rafael.lima@clinicalstudypb.test', password: 'Demo123!' },
  administrator: { email: 'ana.souza@clinicalstudypb.test', password: 'Admin123!' },
};
const PARTICIPANT_PASSWORD = 'QaDemo123!';

async function call(method, path, token, body) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    throw new Error(`API indisponível em ${API_URL} (${error.cause?.code ?? error.message}). Suba o backend antes.`);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.message ? (Array.isArray(payload.message) ? payload.message.join('; ') : payload.message) : '';
    throw new Error(`${method} ${path} → HTTP ${response.status}${payload?.code ? ` ${payload.code}` : ''} ${detail}`.trim());
  }
  return payload;
}

async function login(account) {
  const { email, password } = DEMO[account];
  try {
    return await call('POST', '/auth/login', null, { email, password });
  } catch (error) {
    throw new Error(`Login de ${email} falhou. Rode o seed de demonstração (ALLOW_DEMO_SEED=true npm run db:seed:demo). ${error.message}`);
  }
}

const step = (message) => console.log(`  • ${message}`);
const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
const suffix = Date.now().toString(36);
// A agenda compara a data civil de São Paulo com a inclusão (hoje): "agora" é sempre válido.
const minutesFromNow = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
const daysFromNow = (days, hour = 9) => {
  const date = new Date(Date.now() + days * 86_400_000);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

console.log(`Criando massa RF12–RF15 em ${API_URL}…`);
const researcher = await login('researcher');
const coordinator = await login('coordinator');
const administrator = await login('administrator');
const R = researcher.accessToken;
const C = coordinator.accessToken;
const A = administrator.accessToken;

// 1. Estudo e protocolo (Pesquisador).
const study = await call('POST', '/studies', R, {
  title: `QA RF12-RF15 ${stamp}`,
  objective: 'Massa fictícia para validar agendamento, situação, resultados e histórico de visitas (RF12–RF15).',
  startDate: '2020-01-01',
  endDate: '2099-12-31',
  participantLimit: 10,
  participantsLinked: 0,
});
step(`Estudo ${study.code} "${study.title}" (${study.id})`);
const inclusion = await call('POST', `/studies/${study.id}/criteria`, R, { type: 'Inclusão', description: 'Ter entre 18 e 65 anos (fictício).', active: true });
const exclusion = await call('POST', `/studies/${study.id}/criteria`, R, { type: 'Exclusão', description: 'Participar de outro estudo clínico (fictício).', active: true });
step('Critérios: 1 de inclusão e 1 de exclusão');

const protocol = [
  { name: 'Consulta inicial', order: 1, intervalDays: null, description: 'Primeira visita após a inclusão.',
    activities: [{ name: 'Pressão arterial', type: 'Exame', description: 'Aferição em repouso.' }, { name: 'Questionário de sono', type: 'Questionário', description: null }] },
  { name: 'Retorno', order: 2, intervalDays: 14, description: null,
    activities: [{ name: 'Pressão arterial', type: 'Exame', description: null }] },
  // Sem agendamento: continua editável (ordem e atividades) para os testes S3C-W1-02/03.
  { name: 'Encerramento', order: 3, intervalDays: 30, description: 'Visita final do protocolo.',
    activities: [{ name: 'Avaliação final', type: 'Questionário', description: null }] },
];
const visits = {};
for (const { activities, ...visit } of protocol) {
  const created = await call('POST', `/studies/${study.id}/visits`, R, visit);
  created.activities = [];
  for (const activity of activities) created.activities.push(await call('POST', `/studies/${study.id}/visits/${created.id}/activities`, R, activity));
  visits[visit.name] = created;
}
step('Visitas previstas: 1. Consulta inicial (2 atividades), 2. Retorno (1), 3. Encerramento (1, sem agendamento)');

await call('PATCH', `/studies/${study.id}/status`, R, { status: 'recrutamento' });
await call('PUT', `/studies/${study.id}/coordinators/${coordinator.user.id}`, A);
step('Estudo em recrutamento, com Rafael Lima (Coordenador) vinculado');

// 2. Candidatos (Coordenador). Contas de Participante criadas pelo Administrador, para o login no app.
const people = [
  { key: 'ana', name: 'Ana Ribeiro QA', include: true },
  { key: 'bruno', name: 'Bruno Teixeira QA', include: true },
  { key: 'carla', name: 'Carla Mendes QA', include: true },
  { key: 'davi', name: 'Davi Rocha QA', include: false },
];
const participants = {};
for (const person of people) {
  const email = `qa.${person.key}.${suffix}@example.test`;
  // Sufixo da execução no nome: sem ele, rodar o script de novo cria contas homônimas (ambíguas no seletor do Coordenador).
  person.name = `${person.name} ${suffix.slice(-4)}`;
  const account = await call('POST', '/users', A, { name: person.name, email, phone: '83999990000', role: 'Participante', password: PARTICIPANT_PASSWORD });
  const candidate = await call('POST', `/studies/${study.id}/candidates`, C, { id_usuario: account.id, name: person.name, email });
  await call('POST', `/studies/${study.id}/candidates/${candidate.id}/eligibility-assessments`, C, {
    evaluations: [{ criterionId: inclusion.id, result: 'Atende' }, { criterionId: exclusion.id, result: 'Não atende' }],
  });
  await call('POST', `/studies/${study.id}/candidates/${candidate.id}/consents`, C, { status: 'Registrado', termVersion: 'termo-qa-v1' });
  const entry = { name: person.name, email, candidateId: candidate.id, participationId: null };
  if (person.include) {
    const included = await call('POST', `/studies/${study.id}/candidates/${candidate.id}/include`, C);
    entry.participationId = included.participationId;
  }
  participants[person.key] = entry;
}
step('Candidatos: Ana, Bruno e Carla incluídos; Davi elegível com consentimento, NÃO incluído');

// 3. Agenda (RF12) e situação (RF13) pelo Coordenador; resultados (RF14) pelo Pesquisador.
const schedule = (person, visitName, scheduledAt, observation = null) => call('POST', `/studies/${study.id}/scheduled-visits`, C, {
  participationId: participants[person].participationId, plannedVisitId: visits[visitName].id, scheduledAt, ...(observation ? { observation } : {}),
});
const setStatus = (scheduled, body) => call('PATCH', `/studies/${study.id}/scheduled-visits/${scheduled.id}/status`, C, body);
const agenda = [];

const anaFirst = await schedule('ana', 'Consulta inicial', minutesFromNow(-2), 'Trazer exames anteriores.');
await setStatus(anaFirst, { status: 'Realizada', realizedAt: minutesFromNow(-1) });
const [pressure, sleep] = visits['Consulta inicial'].activities;
await call('POST', `/studies/${study.id}/scheduled-visits/${anaFirst.id}/results`, R, { activityId: pressure.id, value: '120/80', unit: 'mmHg', observation: 'Resultado fictício.' });
await call('POST', `/studies/${study.id}/scheduled-visits/${anaFirst.id}/results`, R, { activityId: sleep.id, value: '7', unit: 'pontos', observation: null });
agenda.push(['Ana', 'Consulta inicial', 'Realizada', 'resultados das 2 atividades registrados']);
await schedule('ana', 'Retorno', daysFromNow(14));
agenda.push(['Ana', 'Retorno', 'Agendada', 'daqui a 14 dias']);

const brunoFirst = await schedule('bruno', 'Consulta inicial', minutesFromNow(-2));
await setStatus(brunoFirst, { status: 'Ausente' });
await schedule('bruno', 'Consulta inicial', daysFromNow(7), 'Reagendada após ausência.');
agenda.push(['Bruno', 'Consulta inicial', 'Ausente', 'hoje']);
agenda.push(['Bruno', 'Consulta inicial', 'Agendada', 'daqui a 7 dias (novo agendamento após a ausência)']);

const carlaFirst = await schedule('carla', 'Consulta inicial', daysFromNow(3));
await setStatus(carlaFirst, { status: 'Cancelada' });
agenda.push(['Carla', 'Consulta inicial', 'Cancelada', 'era daqui a 3 dias; sem resultados']);
step(`Agenda: ${agenda.length} visitas (Realizada, Agendada ×2, Ausente, Cancelada)`);

if (toExecution) {
  await call('PATCH', `/studies/${study.id}/status`, R, { status: 'execução' });
  step('Estudo movido para execução');
}

// 4. Conferência: o histórico (RF15) precisa refletir o que foi gravado, pelos dois perfis.
for (const [label, token] of [['Pesquisador', R], ['Coordenador', C]]) {
  const history = await call('GET', `/studies/${study.id}/participants/${participants.ana.participationId}/history`, token);
  const results = history.visits.flatMap((visit) => visit.results ?? []).length;
  if (history.visits.length !== 2 || results !== 2) throw new Error(`Histórico da Ana pelo ${label} inesperado: ${history.visits.length} visitas, ${results} resultados.`);
}
step('Histórico conferido pelo Pesquisador e pelo Coordenador');

const summary = {
  apiUrl: API_URL,
  createdAt: new Date().toISOString(),
  study: { id: study.id, code: study.code, title: study.title, status: toExecution ? 'execução' : 'recrutamento' },
  accounts: {
    pesquisador: DEMO.researcher.email, coordenador: DEMO.coordinator.email, senhaDemo: DEMO.researcher.password,
    participantes: Object.fromEntries(Object.entries(participants).map(([key, value]) => [key, value.email])),
    senhaParticipantes: PARTICIPANT_PASSWORD,
  },
  plannedVisits: Object.values(visits).map(({ id, name, order, activities }) => ({ id, order, name, activities: activities.map((item) => item.name) })),
  participants,
  agenda: agenda.map(([participant, visit, status, note]) => ({ participant, visit, status, note })),
};
if (outFile) {
  writeFileSync(outFile, `${JSON.stringify(summary, null, 2)}\n`);
  step(`Identificadores gravados em ${outFile}`);
}

console.log(`\nMassa pronta: ${study.code} — ${study.title} (${summary.study.status})`);
console.log(`Participantes (senha ${PARTICIPANT_PASSWORD}):`);
for (const value of Object.values(participants)) console.log(`  ${value.name.padEnd(23)} ${value.email}${value.participationId ? '' : '  (não incluído)'}`);
console.log('Agenda:');
for (const [participant, visit, status, note] of agenda) console.log(`  ${participant.padEnd(6)} ${visit.padEnd(17)} ${status.padEnd(10)} ${note}`);
