import type { AuthenticatedRequest } from '../studies/studiesApi';
import { criteriaApi, type CriterionType } from '../studies/criteriaApi';
import { CandidateSubmissionError, type CandidateInput } from './candidateValidation';

export const CANDIDATE_STATUSES = ['Novo', 'Em avaliação', 'Elegível', 'Inelegível', 'Incluído', 'Desistiu'] as const;
export type CandidateStatus = typeof CANDIDATE_STATUSES[number];

/** Modelo da listagem; título obtido das opções de estudos, nunca inferido do candidato. */
export interface Candidate {
  id: string;
  name: string;
  studyId: string;
  studyTitle: string;
  /** registeredAt conforme retornado pela API (data ou timestamp). */
  enrollmentDate: string;
  status: CandidateStatus;
  /**
   * Conta de Participante vinculada (id_usuario). `null` identifica o candidato legado,
   * cadastrado antes do vínculo obrigatório: somente consulta nas etapas que exigem conta (D10).
   * Ausente quando a origem não informa o vínculo.
   */
  accountId?: string | null;
}

/** Legado sem conta (D10): pode ser consultado, mas não avança em elegibilidade, consentimento ou inclusão. */
export const isLegacyCandidate = (candidate: Pick<Candidate, 'accountId'>) => candidate.accountId === null;

export const LEGACY_CANDIDATE_MESSAGE = 'Candidato legado sem conta de participante vinculada: permitido somente consultar. Avaliação, consentimento e inclusão exigem conta.';

/** 422 CANDIDATO_SEM_VINCULO: o servidor recusou a etapa porque o candidato é legado (D10). */
export function isLegacyCandidateRejection(status: number, body: unknown): boolean {
  return status === 422 && (body as { codigo?: unknown } | null)?.codigo === 'CANDIDATO_SEM_VINCULO';
}

export type CandidatesByStudyQuery = (
  request: AuthenticatedRequest,
  studyId: string,
  signal?: AbortSignal,
) => Promise<readonly Candidate[]>;

export class CandidatesApiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

export interface CandidateResponse {
  id: string;
  studyId: string;
  name: string;
  email: string | null;
  status: CandidateStatus;
  registeredAt: string;
  id_usuario?: string | null;
}

/** Converte os campos internos para o contrato HTTP, incluindo o vínculo obrigatório. */
export function toCreateCandidateBody(input: CandidateInput): { id_usuario: string; name: string; email?: string } {
  const email = input.email?.trim();
  return { id_usuario: input.id_usuario, name: input.nome.trim(), ...(email ? { email } : {}) };
}

function isCandidateResponse(value: unknown): value is CandidateResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CandidateResponse>;
  return typeof candidate.id === 'string' && candidate.id.length > 0
    && typeof candidate.studyId === 'string' && typeof candidate.name === 'string'
    && (candidate.email === null || typeof candidate.email === 'string')
    && CANDIDATE_STATUSES.includes(candidate.status as CandidateStatus)
    && typeof candidate.registeredAt === 'string' && /^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(candidate.registeredAt)
    && (candidate.id_usuario === undefined || candidate.id_usuario === null || typeof candidate.id_usuario === 'string');
}

async function recruitmentRequest(request: AuthenticatedRequest, studyId: string, options: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await request(`/studies/${encodeURIComponent(studyId)}/candidates`, options);
  } catch {
    throw new CandidatesApiError('Não foi possível comunicar com o servidor. Tente novamente.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'Dados inválidos. Confira os campos e a situação do estudo.',
      401: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
      403: 'Você não tem permissão para cadastrar ou consultar candidatos neste estudo.',
      404: 'Estudo não encontrado. Atualize os estudos disponíveis.',
      409: 'O cadastro foi recusado por conflito. Consulte a listagem antes de tentar novamente.',
      422: 'A conta selecionada não é uma conta de participante ativa. Atualize as contas disponíveis.',
    };
    const errorBody = body as { message?: unknown; mensagem?: unknown } | null;
    const message = errorBody?.message ?? errorBody?.mensagem;
    const detail = typeof message === 'string' ? message
      : Array.isArray(message) ? message.filter((item): item is string => typeof item === 'string').join(' ') : '';
    const requestMethod = options.method ?? 'GET';
    const mayUseDetail = response.status === 400 || (requestMethod === 'POST' && [409, 422].includes(response.status));
    throw new CandidatesApiError(mayUseDetail && detail.trim() ? detail
      : messages[response.status] ?? 'Não foi possível concluir a solicitação. Tente novamente.', response.status);
  }
  return body;
}

const listByStudy: CandidatesByStudyQuery = async (request, studyId, signal) => {
  const body = await recruitmentRequest(request, studyId, { signal });
  if (!Array.isArray(body) || !body.every(isCandidateResponse)) {
    throw new CandidatesApiError('O servidor retornou uma listagem de candidatos inválida. Tente novamente.');
  }
  return body.filter((candidate) => candidate.studyId === studyId).map((candidate) => ({
    id: candidate.id, studyId: candidate.studyId, name: candidate.name,
    studyTitle: '', enrollmentDate: candidate.registeredAt, status: candidate.status,
    ...(candidate.id_usuario !== undefined ? { accountId: candidate.id_usuario } : {}),
  }));
};

const create = async (request: AuthenticatedRequest, input: CandidateInput): Promise<void> => {
  try {
    await recruitmentRequest(request, input.id_estudo, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(toCreateCandidateBody(input)),
    });
  } catch (error) {
    if (error instanceof CandidatesApiError) {
      throw new CandidateSubmissionError(error.message, error.status === 422 ? { userId: error.message } : {});
    }
    throw error;
  }
};

export type EligibilityCriterionResult = 'Atende' | 'Não atende' | 'Pendente';

export interface CriterionEvaluationInput {
  criterionId: string;
  result: EligibilityCriterionResult;
  observation?: string | null;
}

export interface EvaluateCandidateInput {
  evaluations: CriterionEvaluationInput[];
}

/** Mesmo contrato de status no cadastro, na listagem e na avaliação. */
export type CandidateRecruitmentStatus = CandidateStatus;

export interface CandidateEligibilityAssessment {
  candidateId: string;
  studyId: string;
  status: CandidateRecruitmentStatus;
  evaluations: (CriterionEvaluationInput & {
    id: string;
    criterionType: CriterionType;
    criterionDescription: string;
    observation: string | null;
    evaluatorId: string;
    evaluatedAt: string;
  })[];
}

export class EligibilityApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'EligibilityApiError';
  }
}

const listEligibilityCriteria: typeof criteriaApi.list = (...args) => criteriaApi.list(...args);

function isEligibilityAssessment(value: unknown, studyId: string, candidateId: string): value is CandidateEligibilityAssessment {
  if (!value || typeof value !== 'object') return false;
  const body = value as Partial<CandidateEligibilityAssessment>;
  const ids = new Set<string>();
  return body.studyId === studyId && body.candidateId === candidateId
    && CANDIDATE_STATUSES.includes(body.status as CandidateStatus)
    && Array.isArray(body.evaluations) && body.evaluations.every((item) => {
      if (!item || typeof item !== 'object') return false;
      const valid = typeof item.id === 'string' && item.id.length > 0
        && typeof item.criterionId === 'string' && item.criterionId.length > 0 && !ids.has(item.criterionId)
        && ['Inclusão', 'Exclusão'].includes(item.criterionType) && typeof item.criterionDescription === 'string'
        && ['Atende', 'Não atende', 'Pendente'].includes(item.result)
        && (item.observation === null || typeof item.observation === 'string')
        && typeof item.evaluatorId === 'string' && item.evaluatorId.length > 0
        && typeof item.evaluatedAt === 'string' && !Number.isNaN(Date.parse(item.evaluatedAt));
      ids.add(item.criterionId);
      return valid;
    });
}

async function eligibilityRequest(request: AuthenticatedRequest, studyId: string, candidateId: string, options: RequestInit): Promise<CandidateEligibilityAssessment> {
  let response: Response;
  try {
    response = await request(`/studies/${encodeURIComponent(studyId)}/candidates/${encodeURIComponent(candidateId)}/eligibility-assessments`, options);
  } catch {
    throw new EligibilityApiError('Não foi possível comunicar com o servidor. Consulte a avaliação antes de tentar registrar novamente.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'A avaliação foi recusada. Confira as respostas, os critérios ativos e a situação do candidato e do estudo.',
      401: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
      403: 'Você não tem permissão para consultar ou registrar avaliações neste estudo.',
      404: 'Estudo ou candidato não encontrado neste estudo. Atualize a listagem.',
    };
    if (isLegacyCandidateRejection(response.status, body)) throw new EligibilityApiError(LEGACY_CANDIDATE_MESSAGE, response.status);
    const message = (body as { message?: unknown } | null)?.message;
    const detail = typeof message === 'string' ? message
      : Array.isArray(message) ? message.filter((item): item is string => typeof item === 'string').join(' ') : '';
    throw new EligibilityApiError(response.status === 400 && detail.trim() ? detail
      : messages[response.status] ?? 'Não foi possível concluir a avaliação. Consulte os dados e tente novamente.', response.status);
  }
  if (!isEligibilityAssessment(body, studyId, candidateId)
    || (options.method === 'POST' && !['Elegível', 'Inelegível', 'Em avaliação'].includes(body.status))) {
    throw new EligibilityApiError('O servidor retornou uma avaliação inválida. Consulte a avaliação antes de tentar registrar novamente.');
  }
  return body;
}

// GET /studies/:studyId/candidates/:candidateId/eligibility-assessments
const getEligibilityAssessment: (
  request: AuthenticatedRequest, studyId: string, candidateId: string, signal?: AbortSignal,
) => Promise<CandidateEligibilityAssessment> = async (request, studyId, candidateId, signal) => {
  return eligibilityRequest(request, studyId, candidateId, { signal });
};

// POST na mesma rota, com { evaluations }, sem enviar status calculado no frontend.
const registerEligibilityAssessment: (
  request: AuthenticatedRequest, studyId: string, candidateId: string, input: EvaluateCandidateInput, signal?: AbortSignal,
) => Promise<CandidateEligibilityAssessment> = async (request, studyId, candidateId, input, signal) => {
  const result = await eligibilityRequest(request, studyId, candidateId, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ evaluations: input.evaluations.map(({ criterionId, result, observation }) => ({ criterionId, result, ...(observation != null ? { observation } : {}) })) }),
  });
  if (input.evaluations.some(({ criterionId }) => !result.evaluations.some((item) => item.criterionId === criterionId))) {
    throw new EligibilityApiError('O servidor retornou uma avaliação incompleta. Consulte a avaliação antes de tentar registrar novamente.');
  }
  return result;
};

export type CandidateConsentStatus = 'Registrado' | 'Recusado' | 'Revogado';

export interface RegisterCandidateConsentInput {
  status: CandidateConsentStatus;
  termVersion: string;
  observation?: string | null;
}

export interface CandidateConsent {
  candidateId: string;
  studyId: string;
  status: CandidateConsentStatus | null;
  termVersion: string | null;
  registeredAt: string | null;
  registrarId: string | null;
  observation: string | null;
}

export const CONSENT_UNAVAILABLE_MESSAGE = 'A consulta e o registro de consentimento simulado ainda não estão disponíveis para o Coordenador. Dependem da liberação de acesso ao estudo e da integração com a API. Nenhum consentimento será salvo.';

export class ConsentUnavailableError extends Error {
  constructor() {
    super(CONSENT_UNAVAILABLE_MESSAGE);
    this.name = 'ConsentUnavailableError';
  }
}

export class ConsentApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'ConsentApiError';
  }
}

/** Confere também a identidade antes de apresentar qualquer sucesso. */
export function isCandidateConsent(value: unknown, studyId: string, candidateId: string): value is CandidateConsent {
  if (!value || typeof value !== 'object') return false;
  const consent = value as Partial<CandidateConsent>;
  if (consent.studyId !== studyId || consent.candidateId !== candidateId) return false;
  if (consent.status === null) return consent.termVersion === null && consent.registeredAt === null && consent.registrarId === null && consent.observation === null;
  return ['Registrado', 'Recusado', 'Revogado'].includes(consent.status as string)
    && typeof consent.termVersion === 'string' && consent.termVersion.trim().length > 0 && consent.termVersion.length <= 50
    && typeof consent.registeredAt === 'string' && !Number.isNaN(Date.parse(consent.registeredAt))
    && typeof consent.registrarId === 'string' && consent.registrarId.length > 0
    && (consent.observation === null || (typeof consent.observation === 'string' && consent.observation.length <= 2000));
}

async function consentRequest(request: AuthenticatedRequest, studyId: string, candidateId: string, options: RequestInit): Promise<CandidateConsent> {
  let response: Response;
  try {
    response = await request(`/studies/${encodeURIComponent(studyId)}/candidates/${encodeURIComponent(candidateId)}/consents`, options);
  } catch {
    throw new ConsentApiError('Não foi possível comunicar com o servidor. Consulte o consentimento antes de tentar registrar novamente.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<number, string> = {
      400: 'O consentimento foi recusado. Confira os campos e a situação do estudo.',
      401: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
      403: 'Você não tem permissão para consultar ou registrar consentimentos neste estudo.',
      404: 'Estudo ou candidato não encontrado neste estudo. Atualize a listagem.',
    };
    if (isLegacyCandidateRejection(response.status, body)) throw new ConsentApiError(LEGACY_CANDIDATE_MESSAGE, response.status);
    const message = (body as { message?: unknown } | null)?.message;
    const detail = typeof message === 'string' ? message
      : Array.isArray(message) ? message.filter((item): item is string => typeof item === 'string').join(' ') : '';
    throw new ConsentApiError(response.status === 400 && detail.trim() ? detail
      : messages[response.status] ?? 'Não foi possível concluir a solicitação de consentimento. Consulte os dados e tente novamente.', response.status);
  }
  if (!isCandidateConsent(body, studyId, candidateId) || (options.method === 'POST' && body.status === null)) {
    throw new ConsentApiError('O servidor retornou um consentimento inválido. Consulte o registro antes de tentar novamente.');
  }
  return body;
}

const getConsent: (
  request: AuthenticatedRequest, studyId: string, candidateId: string, signal?: AbortSignal,
) => Promise<CandidateConsent> = async (request, studyId, candidateId, signal) => {
  return consentRequest(request, studyId, candidateId, { signal });
};

const registerConsent: (
  request: AuthenticatedRequest, studyId: string, candidateId: string, input: RegisterCandidateConsentInput, signal?: AbortSignal,
) => Promise<CandidateConsent> = async (request, studyId, candidateId, input, signal) => {
  return consentRequest(request, studyId, candidateId, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ status: input.status, termVersion: input.termVersion, ...(input.observation !== undefined ? { observation: input.observation } : {}) }),
  });
};

export interface CandidateInclusion {
  participationId: string;
  candidateId: string;
  studyId: string;
  includedAt: string;
  participationStatus: 'Ativo';
  participantsLinked: number;
  participantLimit: number;
}

export const INCLUSION_UNAVAILABLE_MESSAGE = 'A inclusão de participantes não está disponível nesta visualização. Nenhuma inclusão será realizada.';
export const INCLUSION_ERROR_MESSAGE = 'Não foi possível concluir a inclusão. Tente novamente.';
export const INVALID_INCLUSION_MESSAGE = INCLUSION_ERROR_MESSAGE;
export const INCLUSION_FORBIDDEN_MESSAGE = 'A inclusão não é permitida neste estudo: ele não está mais em recrutamento (por exemplo, foi encerrado) ou está fora do seu acesso. Atualize a lista de estudos.';

const INCLUSION_ERROR_MESSAGES: Record<string, string> = {
  CANDIDATE_INELIGIBLE: 'O candidato não atende aos critérios de elegibilidade do estudo.',
  ELIGIBILITY_PENDING: 'A avaliação de elegibilidade do candidato ainda não foi concluída.',
  CONSENT_MISSING: 'O consentimento simulado do candidato ainda não foi registrado.',
  CONSENT_NOT_GRANTED: 'O candidato não possui consentimento válido para participar.',
  STUDY_FULL: 'O estudo não possui vagas disponíveis.',
  CANDIDATE_ALREADY_INCLUDED: 'Este candidato já foi incluído no estudo.',
};

export class CandidateInclusionError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = 'CandidateInclusionError';
  }
}

/** Valida também a identidade do resultado, inclusive quando a operação é injetada. */
export function isCandidateInclusion(value: unknown, studyId: string, candidateId: string): value is CandidateInclusion {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<CandidateInclusion>;
  const date = typeof result.includedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(result.includedAt)
    ? new Date(`${result.includedAt}T00:00:00Z`) : null;
  return typeof result.participationId === 'string' && result.participationId.trim().length > 0
    && result.candidateId === candidateId && result.studyId === studyId
    && date !== null && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === result.includedAt
    && result.participationStatus === 'Ativo'
    && Number.isInteger(result.participantsLinked) && Number.isInteger(result.participantLimit)
    && result.participantsLinked! > 0 && result.participantsLinked! <= result.participantLimit!;
}

// POST sem corpo; a autorização e os requisitos da inclusão são verificados no servidor.
const include = async (request: AuthenticatedRequest, studyId: string, candidateId: string, signal?: AbortSignal): Promise<CandidateInclusion> => {
  let response: Response;
  try {
    response = await request(`/studies/${encodeURIComponent(studyId)}/candidates/${encodeURIComponent(candidateId)}/include`, { method: 'POST', ...(signal ? { signal } : {}) });
  } catch {
    throw new CandidateInclusionError(INCLUSION_ERROR_MESSAGE);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const fallbacks: Record<number, string> = {
      401: 'Sua sessão expirou ou não está autorizada. Entre novamente para continuar.',
      // O Coordenador recebe 403 quando o estudo deixou o recrutamento (inclusive encerrado) ou está fora do seu acesso.
      403: INCLUSION_FORBIDDEN_MESSAGE,
      404: 'Estudo ou candidato não encontrado.',
    };
    if (isLegacyCandidateRejection(response.status, body)) throw new CandidateInclusionError(LEGACY_CANDIDATE_MESSAGE, response.status, 'CANDIDATO_SEM_VINCULO');
    const value = (body as { code?: unknown } | null)?.code;
    const code = typeof value === 'string' ? value : undefined;
    // Só códigos de domínio conhecidos em uma recusa de negócio identificam a causa.
    // Mensagens textuais, códigos desconhecidos e respostas sem code não são classificados.
    const message = response.status === 400 && code && Object.hasOwn(INCLUSION_ERROR_MESSAGES, code)
      ? INCLUSION_ERROR_MESSAGES[code] : fallbacks[response.status] ?? INCLUSION_ERROR_MESSAGE;
    throw new CandidateInclusionError(message, response.status, code);
  }
  if (!isCandidateInclusion(body, studyId, candidateId)) throw new CandidateInclusionError(INVALID_INCLUSION_MESSAGE);
  return body;
};

export const candidatesApi = { create, listByStudy, listEligibilityCriteria, getEligibilityAssessment, registerEligibilityAssessment, getConsent, registerConsent, include };
