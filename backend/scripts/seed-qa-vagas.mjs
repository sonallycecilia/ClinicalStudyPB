/**
 * Massa reproduzível para validar vagas e estados no recrutamento (S4-W1-03).
 *
 * Cria pela API, com os perfis reais:
 *   Estudo A "vagas": limite de 2 vagas e 3 candidatos ELEGÍVEIS com consentimento, nenhum incluído.
 *     → incluir o 1º (1/2), o 2º ocupa a ÚLTIMA vaga (2/2), o 3º deve ser recusado (STUDY_FULL).
 *   Estudo B "encerramento": 1 candidato elegível com consentimento, estudo em recrutamento.
 *     → abrir a inclusão na Web e, antes de confirmar, encerrar o estudo (Pesquisador); a inclusão deve ser bloqueada.
 * Nenhum candidato é incluído pelo script: as inclusões são o objeto do teste na Web.
 *
 * Uso (em backend/): npm run seed:qa:vagas [-- --out massa-vagas.json]
 * API_URL (padrão http://localhost:3000). Fora de localhost exige ALLOW_QA_SEED=true.
 */
import { writeFileSync } from 'node:fs';

const API_URL = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const outIndex = process.argv.indexOf('--out');
const outFile = outIndex >= 0 ? process.argv[outIndex + 1] : null;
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
    const detail = payload?.message ?? payload?.mensagem ?? '';
    throw new Error(`${method} ${path} → HTTP ${response.status} ${Array.isArray(detail) ? detail.join('; ') : detail}`.trim());
  }
  return payload;
}
const login = async (account) => call('POST', '/auth/login', null, DEMO[account]).catch((error) => {
  throw new Error(`Login de ${DEMO[account].email} falhou. Rode o seed de demonstração. ${error.message}`);
});

const suffix = Date.now().toString(36);
const tag = suffix.slice(-4);
const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).format(new Date());

console.log(`Criando massa de vagas e estados em ${API_URL}…`);
const researcher = await login('researcher');
const coordinator = await login('coordinator');
const administrator = await login('administrator');

async function recruitingStudy(label, participantLimit) {
  const study = await call('POST', '/studies', researcher.accessToken, {
    title: `QA Vagas ${label} ${stamp}`,
    objective: 'Massa fictícia para validar a última vaga e o bloqueio de inclusão em estudo encerrado (S4-W1-03).',
    startDate: '2020-01-01', endDate: '2099-12-31', participantLimit, participantsLinked: 0,
  });
  const inclusion = await call('POST', `/studies/${study.id}/criteria`, researcher.accessToken, { type: 'Inclusão', description: 'Ter entre 18 e 65 anos (fictício).', active: true });
  const exclusion = await call('POST', `/studies/${study.id}/criteria`, researcher.accessToken, { type: 'Exclusão', description: 'Participar de outro estudo clínico (fictício).', active: true });
  await call('PATCH', `/studies/${study.id}/status`, researcher.accessToken, { status: 'recrutamento' });
  await call('PUT', `/studies/${study.id}/coordinators/${coordinator.user.id}`, administrator.accessToken);
  return { ...study, criteria: { inclusion, exclusion } };
}

async function eligibleCandidate(study, key, name) {
  const fullName = `${name} ${tag}`;
  const email = `qa.vagas.${key}.${suffix}@example.test`;
  const account = await call('POST', '/users', administrator.accessToken, { name: fullName, email, phone: '83999990000', role: 'Participante', password: PARTICIPANT_PASSWORD });
  const candidate = await call('POST', `/studies/${study.id}/candidates`, coordinator.accessToken, { id_usuario: account.id, name: fullName, email });
  await call('POST', `/studies/${study.id}/candidates/${candidate.id}/eligibility-assessments`, coordinator.accessToken, {
    evaluations: [{ criterionId: study.criteria.inclusion.id, result: 'Atende' }, { criterionId: study.criteria.exclusion.id, result: 'Não atende' }],
  });
  await call('POST', `/studies/${study.id}/candidates/${candidate.id}/consents`, coordinator.accessToken, { status: 'Registrado', termVersion: 'termo-qa-v1' });
  return { name: fullName, email, candidateId: candidate.id };
}

const slots = await recruitingStudy('A', 2);
const slotCandidates = [
  await eligibleCandidate(slots, 'a1', 'Helena Prado QA'),
  await eligibleCandidate(slots, 'a2', 'Igor Matos QA'),
  await eligibleCandidate(slots, 'a3', 'Júlia Nunes QA'),
];
console.log(`  • Estudo A ${slots.code} "${slots.title}": 0/2 vagas, 3 candidatos elegíveis com consentimento`);

const closing = await recruitingStudy('B', 5);
const closingCandidate = await eligibleCandidate(closing, 'b1', 'Lucas Freire QA');
console.log(`  • Estudo B ${closing.code} "${closing.title}": recrutamento, 1 candidato elegível com consentimento`);

const summary = {
  apiUrl: API_URL, createdAt: new Date().toISOString(), participantPassword: PARTICIPANT_PASSWORD,
  slots: { id: slots.id, code: slots.code, title: slots.title, participantLimit: 2, candidates: slotCandidates },
  closing: { id: closing.id, code: closing.code, title: closing.title, candidates: [closingCandidate] },
};
if (outFile) writeFileSync(outFile, `${JSON.stringify(summary, null, 2)}\n`);

console.log('\nRoteiro (Coordenador rafael.lima, tela Candidatos e participantes):');
console.log(`  A) ${slots.title}: incluir ${slotCandidates[0].name} (1/2) e ${slotCandidates[1].name} (2/2, última vaga);`);
console.log(`     incluir ${slotCandidates[2].name} → recusa "sem vagas".`);
console.log(`  B) ${closing.title}: abrir a inclusão de ${closingCandidate.name}; como Pesquisadora, levar o estudo a`);
console.log('     execução e encerrado; confirmar a inclusão → bloqueio pela fase do estudo.');
