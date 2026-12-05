import type { AuthenticatedRequest } from '../studies/studiesApi';
import { backendCode, backendMessage } from '../participants/apiErrors';
import { monitoringMock } from './monitoringMock';

/**
 * Contratos RF19–RF22 ainda não publicados (S4-PO-01): os caminhos abaixo são a proposta de trabalho.
 * Ao publicar o OpenAPI, ajustar somente este bloco e os guardas de tipo (S4-W2-04).
 */
export const MONITORING_PATHS = {
  indicators: (studyId: string) => `/studies/${encodeURIComponent(studyId)}/indicators`,
  report: (studyId: string) => `/studies/${encodeURIComponent(studyId)}/report`,
  pendingRequests: (studyId: string) => `/studies/${encodeURIComponent(studyId)}/requests?status=Pendente`,
  decision: (studyId: string, requestId: string) => `/studies/${encodeURIComponent(studyId)}/requests/${encodeURIComponent(requestId)}/decision`,
};

/** Seis indicadores da S4-BE-03. A taxa de desistência é um percentual de 0 a 100. */
export interface StudyIndicators {
  studyId: string;
  candidates: number;
  included: number;
  vacancies: number;
  visitsRealized: number;
  visitsPending: number;
  dropoutRate: number;
}

export type ParticipationLabel = 'Ativo' | 'Concluído' | 'Retirado';
export interface ReportParticipant {
  participationId: string;
  name: string;
  status: ParticipationLabel;
  includedAt: string;
  visitsRealized: number;
  visitsPending: number;
}
export interface StudyReport {
  studyId: string;
  studyTitle: string;
  status: string;
  generatedAt: string;
  summary: {
    candidates: number; included: number; vacancies: number; withdrawn: number; dropoutRate: number;
    visitsScheduled: number; visitsRealized: number; visitsPending: number; visitsAbsent: number;
  };
  participants: ReportParticipant[];
}

export type RequestType = 'Reagendamento' | 'Retirada';
export type RequestDecision = 'Aprovada' | 'Recusada';
export interface PendingRequest {
  id: string;
  studyId: string;
  participationId: string;
  participantName: string;
  type: RequestType;
  visitName: string | null;
  /** Data sugerida pelo participante (ISO), somente em reagendamentos. */
  requestedDate: string | null;
  reason: string;
  createdAt: string;
}
export interface DecisionResult { id: string; status: RequestDecision; decidedAt: string }

export class MonitoringApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) { super(message); this.name = 'MonitoringApiError'; }
}

const count = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function isStudyIndicators(value: unknown, studyId: string): value is StudyIndicators {
  if (!record(value)) return false;
  const rate = value.dropoutRate;
  return value.studyId === studyId && count(value.candidates) && count(value.included) && count(value.vacancies)
    && count(value.visitsRealized) && count(value.visitsPending)
    && typeof rate === 'number' && rate >= 0 && rate <= 100;
}

export function isStudyReport(value: unknown, studyId: string): value is StudyReport {
  if (!record(value) || value.studyId !== studyId || !text(value.studyTitle) || !text(value.status) || !text(value.generatedAt)) return false;
  const s = value.summary;
  if (!record(s) || !['candidates', 'included', 'vacancies', 'withdrawn', 'visitsScheduled', 'visitsRealized', 'visitsPending', 'visitsAbsent'].every((key) => count(s[key]))) return false;
  if (typeof s.dropoutRate !== 'number' || s.dropoutRate < 0 || s.dropoutRate > 100) return false;
  return Array.isArray(value.participants) && value.participants.every((row) => record(row) && text(row.participationId) && text(row.name)
    && ['Ativo', 'Concluído', 'Retirado'].includes(row.status as string) && text(row.includedAt) && count(row.visitsRealized) && count(row.visitsPending));
}

export function isPendingRequest(value: unknown, studyId: string): value is PendingRequest {
  return record(value) && text(value.id) && value.studyId === studyId && text(value.participationId) && text(value.participantName)
    && (value.type === 'Reagendamento' || value.type === 'Retirada')
    && (value.visitName === null || typeof value.visitName === 'string')
    && (value.requestedDate === null || typeof value.requestedDate === 'string')
    && typeof value.reason === 'string' && text(value.createdAt);
}

const STATUS_MESSAGES: Record<number, string> = {
  401: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
  403: 'Você não tem permissão para acessar este estudo.',
  404: 'Estudo não encontrado. Atualize a lista de estudos.',
};

async function call(request: AuthenticatedRequest, path: string, init: RequestInit, fallback: string): Promise<unknown> {
  let response: Response;
  try {
    response = await request(path, init);
  } catch {
    throw new MonitoringApiError('Não foi possível comunicar com o servidor. Tente novamente.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = backendMessage(body) || (record(body) && typeof body.mensagem === 'string' ? body.mensagem : '');
    // Mensagens de negócio (400/409/422) vêm do servidor; demais status usam texto próprio, sem detalhes internos.
    const business = [400, 409, 422].includes(response.status) && detail;
    throw new MonitoringApiError(business ? detail : STATUS_MESSAGES[response.status] ?? fallback, response.status, backendCode(body) ?? (record(body) && typeof body.codigo === 'string' ? body.codigo : undefined));
  }
  return body;
}

function fromMock<T>(produce: () => T): T {
  try { return produce(); } catch (error) {
    const status = (error as { status?: number }).status;
    throw new MonitoringApiError(error instanceof Error && status ? error.message : 'Dados simulados indisponíveis para este estudo.', status);
  }
}

const withSignal = (signal?: AbortSignal, extra: RequestInit = {}): RequestInit => ({ ...extra, ...(signal ? { signal } : {}) });

export async function getIndicators(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<StudyIndicators> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.indicators(studyId));
  const body = await call(request, MONITORING_PATHS.indicators(studyId), withSignal(signal), 'Não foi possível carregar os indicadores. Tente novamente.');
  if (!isStudyIndicators(body, studyId)) throw new MonitoringApiError('O servidor retornou indicadores inválidos. Tente novamente.');
  return body;
}

export async function getReport(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<StudyReport> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.report(studyId));
  const body = await call(request, MONITORING_PATHS.report(studyId), withSignal(signal), 'Não foi possível carregar o relatório. Tente novamente.');
  if (!isStudyReport(body, studyId)) throw new MonitoringApiError('O servidor retornou um relatório inválido. Tente novamente.');
  return body;
}

export async function listPendingRequests(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<readonly PendingRequest[]> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.pending(studyId));
  const body = await call(request, MONITORING_PATHS.pendingRequests(studyId), withSignal(signal), 'Não foi possível carregar os pedidos. Tente novamente.');
  if (!Array.isArray(body) || !body.every((item) => isPendingRequest(item, studyId))) throw new MonitoringApiError('O servidor retornou uma lista de pedidos inválida. Tente novamente.');
  return body;
}

/** Reenviar a mesma decisão é seguro: o servidor processa o pedido uma vez (RF20) e responde 409 se já foi decidido. */
export async function decideRequest(request: AuthenticatedRequest, studyId: string, requestId: string, decision: RequestDecision): Promise<DecisionResult> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.decide(studyId, requestId, decision));
  const body = await call(request, MONITORING_PATHS.decision(studyId, requestId), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision }),
  }, 'Não foi possível registrar a decisão. Tente novamente.');
  if (!record(body) || !text(body.id) || (body.status !== 'Aprovada' && body.status !== 'Recusada') || !text(body.decidedAt)) {
    throw new MonitoringApiError('O servidor retornou uma decisão inválida. Tente novamente.');
  }
  return { id: body.id, status: body.status, decidedAt: body.decidedAt };
}

/** Diferenças entre painel e relatório do mesmo estudo (S4-W2-04). Lista vazia = coincidem. */
export function reconcile(indicators: StudyIndicators, report: StudyReport): string[] {
  const pairs: [string, number, number][] = [
    ['candidatos', indicators.candidates, report.summary.candidates],
    ['incluídos', indicators.included, report.summary.included],
    ['vagas', indicators.vacancies, report.summary.vacancies],
    ['visitas realizadas', indicators.visitsRealized, report.summary.visitsRealized],
    ['visitas pendentes', indicators.visitsPending, report.summary.visitsPending],
    ['taxa de desistência', indicators.dropoutRate, report.summary.dropoutRate],
  ];
  return pairs.filter(([, a, b]) => a !== b).map(([label, a, b]) => `${label}: painel ${a}, relatório ${b}`);
}

export const monitoringApi = { getIndicators, getReport, listPendingRequests, decideRequest };
