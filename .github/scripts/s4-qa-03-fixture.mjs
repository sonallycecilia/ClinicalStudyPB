// S4-QA-03: prepara pela API real a massa do E2E Mobile.
// Uso: node s4-qa-03-fixture.mjs <pasta de evidências> <arquivo privado de credenciais>
// Variável: S4QA03_API_URL (padrão http://localhost:3000).
//
// Cria uma conta Participante nova, um estudo em recrutamento com critérios e visita prevista,
// o candidato ligado à conta, a avaliação Elegível, o consentimento RF10, a inclusão e uma visita
// agendada para daqui a 7 dias. O aceite do termo por estudo NÃO é registrado aqui: ele fica
// pendente e é o próprio app que o cria durante o Maestro.
// A senha da conta vai só para o arquivo privado. massa.json e massa-log.txt não têm segredos.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [outDir, secretFile] = process.argv.slice(2);
if (!outDir || !secretFile) {
  console.error('Uso: node s4-qa-03-fixture.mjs <pasta de evidências> <arquivo privado de credenciais>');
  process.exit(2);
}
const api = (process.env.S4QA03_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
fs.mkdirSync(outDir, { recursive: true });

const logLines = [];
function log(line) {
  logLines.push(line);
  console.log(line);
}

// Contas fictícias do seed: e-mail e senha lidos do próprio seed, para não duplicar senha em outro arquivo.
const seed = fs.readFileSync(path.join(repoRoot, 'backend/scripts/seed-demo.mjs'), 'utf8');
function seedAccount(role) {
  const match = seed.match(new RegExp(`\\['[^']+',\\s*'([^']+)',\\s*'${role}',\\s*'([^']+)'\\]`));
  if (!match) throw new Error(`Conta ${role} não encontrada no seed.`);
  return { email: `${match[1]}@clinicalstudypb.test`, password: match[2] };
}

async function call(method, route, { token, body, expect }) {
  const response = await fetch(api + route, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (expect !== undefined && response.status !== expect) {
    throw new Error(`${method} ${route}: esperado ${expect}, recebido ${response.status} ${JSON.stringify(data)}`);
  }
  log(`${method} ${route.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '{id}')} -> ${response.status}`);
  return data;
}

async function login(email, password) {
  const data = await call('POST', '/auth/login', { body: { email, password }, expect: 201 });
  const token = data?.accessToken ?? data?.access_token ?? data?.token;
  if (!token) throw new Error('Login sem token na resposta.');
  return token;
}

// Data de hoje no fuso do projeto (America/Sao_Paulo).
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const inSevenDays = new Date(Date.parse(`${today}T12:00:00-03:00`) + 7 * 86400000);
const scheduledDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(inSevenDays);
const scheduledAt = `${scheduledDay}T10:00:00-03:00`;

const tag = `${Date.now()}-${randomBytes(3).toString('hex')}`;
const participantEmail = `participante.s4qa03.${tag}@example.test`;
// Só letras e números: a senha passa pela linha de comando do Maestro (maestro.bat no Windows).
const participantPassword = `S4qa03x${randomBytes(12).toString('hex')}`;
if (process.env.GITHUB_ACTIONS === 'true') console.log(`::add-mask::${participantPassword}`);

log(`S4-QA-03 · preparação da massa · ${new Date().toISOString()}`);
log(`API: ${api}`);

const admin = seedAccount('Administrador');
const researcher = seedAccount('Pesquisador');
const coordinator = seedAccount('Coordenador');
const adminToken = await login(admin.email, admin.password);
const researcherToken = await login(researcher.email, researcher.password);
const coordinatorToken = await login(coordinator.email, coordinator.password);

// 1. Conta Participante criada pelo Administrador.
const account = await call('POST', '/users', {
  token: adminToken,
  body: { name: `Participante S4-QA-03 ${tag}`, email: participantEmail, phone: '83999990000', password: participantPassword, role: 'Participante' },
  expect: 201,
});

// 2. Estudo do Pesquisador, critérios e visita prevista, depois recrutamento.
const studyTitle = `S4-QA-03 Estudo ${tag}`;
const study = await call('POST', '/studies', {
  token: researcherToken,
  body: { title: studyTitle, objective: 'E2E Mobile da S4-QA-03 com API e PostgreSQL reais', startDate: today, endDate: '2099-12-31', participantLimit: 5, participantsLinked: 0 },
  expect: 201,
});
const criteria = {};
for (const type of ['Inclusão', 'Exclusão']) {
  const criterion = await call('POST', `/studies/${study.id}/criteria`, {
    token: researcherToken, body: { type, description: `Critério de ${type} S4-QA-03` }, expect: 201,
  });
  criteria[type] = criterion.id;
}
const plannedVisitName = `Visita inicial S4-QA-03 ${tag}`;
const plannedVisit = await call('POST', `/studies/${study.id}/visits`, {
  token: researcherToken,
  body: { name: plannedVisitName, order: 1, intervalDays: 14, description: 'Visita prevista da massa S4-QA-03' },
  expect: 201,
});
await call('PATCH', `/studies/${study.id}/status`, { token: researcherToken, body: { status: 'recrutamento' }, expect: 200 });
// Desde b88197b, RF08–RF11 exigem o Coordenador vinculado ao estudo pelo Administrador (regra V4 do contrato S4-PO-01).
const coordinatorUser = await call('GET', '/auth/me', { token: coordinatorToken, expect: 200 });
await call('PUT', `/studies/${study.id}/coordinators/${coordinatorUser.id}`, { token: adminToken, expect: 200 });

// 3. Candidato ligado à conta, avaliação Elegível, consentimento RF10 e inclusão.
const candidate = await call('POST', `/studies/${study.id}/candidates`, {
  token: coordinatorToken, body: { id_usuario: account.id, name: `Participante S4-QA-03 ${tag}` }, expect: 201,
});
const assessment = await call('POST', `/studies/${study.id}/candidates/${candidate.id}/eligibility-assessments`, {
  token: coordinatorToken,
  body: { evaluations: [
    { criterionId: criteria['Inclusão'], result: 'Atende' },
    { criterionId: criteria['Exclusão'], result: 'Não atende' },
  ] },
  expect: 201,
});
if (assessment.status !== 'Elegível') throw new Error(`Avaliação não ficou Elegível: ${assessment.status}`);
await call('POST', `/studies/${study.id}/candidates/${candidate.id}/consents`, {
  token: coordinatorToken, body: { status: 'Registrado', termVersion: 'termo-simulado-s4-qa-03-v1' }, expect: 201,
});
const inclusion = await call('POST', `/studies/${study.id}/candidates/${candidate.id}/include`, { token: coordinatorToken, expect: 201 });

// 4. Visita agendada para daqui a 7 dias, às 10h de Brasília.
const scheduled = await call('POST', `/studies/${study.id}/scheduled-visits`, {
  token: researcherToken,
  body: { participationId: inclusion.participationId, plannedVisitId: plannedVisit.id, scheduledAt },
  expect: 201,
});

for (const token of [adminToken, researcherToken, coordinatorToken]) await call('POST', '/auth/logout', { token });

// 5. Pré-condições vistas pela conta do participante. Este login cria uma sessão, encerrada no logout.
const participantToken = await login(participantEmail, participantPassword);
const me = await call('GET', '/auth/me', { token: participantToken, expect: 200 });
if (me.role !== 'Participante' || me.status !== 'Ativo') throw new Error(`Conta inesperada: ${me.role}/${me.status}`);
const myStudies = await call('GET', '/me/studies', { token: participantToken, expect: 200 });
if (!Array.isArray(myStudies) || !myStudies.some((item) => item.study?.id === study.id && item.participationId === inclusion.participationId)) throw new Error('O estudo não aparece em /me/studies.');
const consent = await call('GET', `/me/consents?estudo_id=${study.id}`, { token: participantToken, expect: 200 });
if (consent.estado !== 'pendente') throw new Error(`Aceite deveria estar pendente, veio ${consent.estado}.`);
const upcoming = await call('GET', '/me/visits?scope=upcoming', { token: participantToken, expect: 200 });
if (!Array.isArray(upcoming) || !upcoming.some((visit) => visit.id === scheduled.id)) throw new Error('A visita agendada não aparece em /me/visits.');
await call('POST', '/auth/logout', { token: participantToken, expect: 201 });

const massa = {
  tag,
  apiUrl: api,
  participantUserId: account.id,
  studyId: study.id,
  studyTitle,
  plannedVisitId: plannedVisit.id,
  plannedVisitName,
  candidateId: candidate.id,
  participationId: inclusion.participationId,
  scheduledVisitId: scheduled.id,
  scheduledAt: scheduled.scheduledAt ?? scheduledAt,
  consentVersion: consent.versao,
  consentStateBefore: consent.estado,
  rf10TermVersion: 'termo-simulado-s4-qa-03-v1',
  createdAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(outDir, 'massa.json'), `${JSON.stringify(massa, null, 2)}\n`);
fs.mkdirSync(path.dirname(secretFile), { recursive: true });
fs.writeFileSync(secretFile, `S4QA03_EMAIL=${participantEmail}\nS4QA03_PASSWORD=${participantPassword}\n`, { mode: 0o600 });
log(`Pré-condições aprovadas: conta Participante ativa, estudo em /me/studies, aceite ${consent.estado} (versão ${consent.versao}), visita em /me/visits.`);
fs.writeFileSync(path.join(outDir, 'massa-log.txt'), `${logLines.join('\n')}\n`);
