import type { AuthenticatedRequest } from '../studies/studiesApi';
import { backendCode, backendMessage } from '../participants/apiErrors';
import { monitoringMock } from './monitoringMock';

const enc = encodeURIComponent;

/**
 * Contrato S4-PO-01 (docs/releases/release2/sprint04/contratos-api-rf19-rf22.md).
 * Painel e relatório têm rotas conferidas pelo PO; as rotas de pedidos ainda são propostas.
 */
export const MONITORING_PATHS = {
  dashboard: (studyId: string) => `/studies/${enc(studyId)}/dashboard`,
  report: (studyId: string) => `/studies/${enc(studyId)}/report`,
  rescheduleRequests: (studyId: string) => `/studies/${enc(studyId)}/reschedule-requests?status=Pendente`,
  rescheduleDecision: (studyId: string, requestId: string) => `/studies/${enc(studyId)}/reschedule-requests/${enc(requestId)}`,
  withdrawalRequests: (studyId: string) => `/studies/${enc(studyId)}/withdrawal-requests?status=Pendente`,
  withdrawalCompletion: (studyId: string, requestId: string) => `/studies/${enc(studyId)}/withdrawal-requests/${enc(requestId)}/completion`,
};

/** Seis indicadores de RF21. `dropoutRate` é a taxa de retirada (0 a 100) ou `null` sem participantes incluídos. */
export interface StudyIndicators {
  studyId: string;
  candidates: number;
  included: number;
  vacancies: number;
  visitsRealized: number;
  visitsPending: number;
  dropoutRate: number | null;
}

export interface GroupCount { status: string; count: number }
export interface StudyReport {
  studyId: string;
  studyTitle: string;
  generatedAt: string;
  summary: StudyIndicators;
  recruitment: GroupCount[];
  visits: GroupCount[];
}

export type RequestKind = 'Reagendamento' | 'Retirada';
export interface PendingRequest {
  /** Identifica o pedido na tela: reagendamentos e retiradas têm numerações independentes. */
  key: string;
  id: string;
  kind: RequestKind;
  studyId: string;
  participationId: string | null;
  scheduledVisitId: string | null;
  participantName: string | null;
  visitName: string | null;
  /** Reagendamento: data vigente da visita (AAAA-MM-DD). */
  currentDate: string | null;
  /** Reagendamento: data sugerida pelo participante (AAAA-MM-DD). */
  suggestedDate: string | null;
  /** Retirada: instante da solicitação. */
  requestedAt: string | null;
  reason: string | null;
}
export type RequestAction = 'Aceitar' | 'Recusar' | 'Efetivar';
/** Retirada encerrada pela retirada direta (RF16) registrada antes da efetivação (DV-04). */
export const CLOSED_BY_DIRECT_WITHDRAWAL = 'Encerrada por retirada direta';
export type DecisionStatus = 'Aceita' | 'Recusada' | 'Efetivada' | typeof CLOSED_BY_DIRECT_WITHDRAWAL;
export interface DecisionResult { id: string; status: DecisionStatus }

export class MonitoringApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) { super(message); this.name = 'MonitoringApiError'; }
}

const count = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/** Identificadores chegam como número ou texto, conforme o exemplo do contrato. */
const idText = (value: unknown): string | null => typeof value === 'number' && Number.isInteger(value) ? String(value) : text(value) ? value : null;
const optionalText = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value : null;

function parseSummary(value: unknown, studyId: string): StudyIndicators | null {
  if (!record(value)) return null;
  const rate = value.withdrawalRatePercent;
  if (!count(value.candidateCount) || !count(value.includedCount) || !count(value.availableSlots)
    || !count(value.completedVisitCount) || !count(value.pendingVisitCount)) return null;
  if (rate !== null && !(typeof rate === 'number' && rate >= 0 && rate <= 100)) return null;
  return {
    studyId, candidates: value.candidateCount, included: value.includedCount, vacancies: value.availableSlots,
    visitsRealized: value.completedVisitCount, visitsPending: value.pendingVisitCount, dropoutRate: rate as number | null,
  };
}

export function parseIndicators(value: unknown, studyId: string): StudyIndicators | null {
  if (!record(value) || idText(value.studyId) !== studyId) return null;
  return parseSummary(value, studyId);
}

const groups = (value: unknown): GroupCount[] | null => Array.isArray(value) && value.every((row) => record(row) && text(row.status) && count(row.count))
  ? value.map((row) => ({ status: (row as { status: string }).status, count: (row as { count: number }).count })) : null;

export function parseReport(value: unknown, studyId: string): StudyReport | null {
  if (!record(value) || !record(value.study) || idText(value.study.id) !== studyId || !text(value.study.title) || !text(value.generatedAt)) return null;
  const summary = parseSummary(value.summary, studyId);
  const recruitment = groups(value.recruitment);
  const visits = groups(value.visits);
  return summary && recruitment && visits ? { studyId, studyTitle: value.study.title, generatedAt: value.generatedAt, summary, recruitment, visits } : null;
}

function parseReschedule(value: unknown, studyId: string): PendingRequest | null | undefined {
  if (!record(value)) return undefined;
  const id = idText(value.requestId);
  const visitId = idText(value.scheduledVisitId);
  if (!id || !visitId || !text(value.scheduledDate)) return undefined;
  if (value.studyId !== undefined && idText(value.studyId) !== studyId) return undefined;
  if (typeof value.requestStatus === 'string' && value.requestStatus !== 'Pendente') return null;
  return {
    key: `reagendamento:${id}`, id, kind: 'Reagendamento', studyId, participationId: idText(value.participationId), scheduledVisitId: visitId,
    participantName: optionalText(value.participantName), visitName: optionalText(value.visitName),
    currentDate: value.scheduledDate, suggestedDate: optionalText(value.suggestedDate), requestedAt: null, reason: optionalText(value.reason),
  };
}

function parseWithdrawal(value: unknown, studyId: string): PendingRequest | null | undefined {
  if (!record(value)) return undefined;
  const id = idText(value.requestId);
  const participationId = idText(value.participationId);
  if (!id || !participationId || !text(value.requestedAt)) return undefined;
  if (value.studyId !== undefined && idText(value.studyId) !== studyId) return undefined;
  if (typeof value.requestStatus === 'string' && value.requestStatus !== 'Pendente') return null;
  return {
    key: `retirada:${id}`, id, kind: 'Retirada', studyId, participationId, scheduledVisitId: null,
    participantName: optionalText(value.participantName), visitName: null, currentDate: null, suggestedDate: null,
    requestedAt: value.requestedAt, reason: optionalText(value.reason),
  };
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
const INVALID_LIST = 'O servidor retornou uma lista de pedidos inválida. Tente novamente.';

export async function getIndicators(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<StudyIndicators> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.indicators(studyId));
  const body = await call(request, MONITORING_PATHS.dashboard(studyId), withSignal(signal), 'Não foi possível carregar os indicadores. Tente novamente.');
  const parsed = parseIndicators(body, studyId);
  if (!parsed) throw new MonitoringApiError('O servidor retornou indicadores inválidos. Tente novamente.');
  return parsed;
}

export async function getReport(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<StudyReport> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.report(studyId));
  const body = await call(request, MONITORING_PATHS.report(studyId), withSignal(signal), 'Não foi possível carregar o relatório. Tente novamente.');
  const parsed = parseReport(body, studyId);
  if (!parsed) throw new MonitoringApiError('O servidor retornou um relatório inválido. Tente novamente.');
  return parsed;
}

async function listKind(request: AuthenticatedRequest, path: string, studyId: string, parse: (value: unknown, studyId: string) => PendingRequest | null | undefined, signal?: AbortSignal): Promise<PendingRequest[]> {
  const body = await call(request, path, withSignal(signal), 'Não foi possível carregar os pedidos. Tente novamente.');
  if (!Array.isArray(body)) throw new MonitoringApiError(INVALID_LIST);
  const items = body.map((row) => parse(row, studyId));
  if (items.some((item) => item === undefined)) throw new MonitoringApiError(INVALID_LIST);
  return items.filter((item): item is PendingRequest => item !== null && item !== undefined);
}

/** Pedidos de reagendamento (RF19) e de retirada (RF20) pendentes do estudo, em uma única lista. */
export async function listPendingRequests(request: AuthenticatedRequest, studyId: string, signal?: AbortSignal): Promise<readonly PendingRequest[]> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.pending(studyId));
  const [reschedules, withdrawals] = await Promise.all([
    listKind(request, MONITORING_PATHS.rescheduleRequests(studyId), studyId, parseReschedule, signal),
    listKind(request, MONITORING_PATHS.withdrawalRequests(studyId), studyId, parseWithdrawal, signal),
  ]);
  return [...reschedules, ...withdrawals];
}

/**
 * Reagendamento: aceitar ou recusar (PATCH). Retirada: somente efetivar (PUT, sem corpo).
 * Reenviar é seguro: o servidor aplica uma única vez e responde 409 a uma decisão contrária.
 */
export async function decideRequest(request: AuthenticatedRequest, item: PendingRequest, action: RequestAction): Promise<DecisionResult> {
  if (monitoringMock.enabled) return fromMock(() => monitoringMock.decide(item.studyId, item.kind, item.id, action));
  const fallback = 'Não foi possível registrar a decisão. Tente novamente.';
  let expected: DecisionStatus;
  let body: unknown;
  if (item.kind === 'Retirada') {
    if (action !== 'Efetivar') throw new MonitoringApiError('Retiradas só podem ser efetivadas.');
    expected = 'Efetivada';
    body = await call(request, MONITORING_PATHS.withdrawalCompletion(item.studyId, item.id), { method: 'PUT' }, fallback);
  } else {
    if (action === 'Efetivar') throw new MonitoringApiError('Reagendamentos só podem ser aceitos ou recusados.');
    expected = action === 'Aceitar' ? 'Aceita' : 'Recusada';
    body = await call(request, MONITORING_PATHS.rescheduleDecision(item.studyId, item.id), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: expected }),
    }, fallback);
  }
  if (!record(body) || idText(body.requestId) !== item.id) {
    throw new MonitoringApiError('O servidor retornou uma decisão inválida. Tente novamente.');
  }
  // DV-04: a equipe registrou a retirada direta antes; a API devolve o pedido já encerrado.
  if (item.kind === 'Retirada' && body.requestStatus === CLOSED_BY_DIRECT_WITHDRAWAL) {
    return { id: item.id, status: CLOSED_BY_DIRECT_WITHDRAWAL };
  }
  if (body.requestStatus !== expected) {
    throw new MonitoringApiError('O servidor retornou uma decisão inválida. Tente novamente.');
  }
  return { id: item.id, status: expected };
}

/** Diferenças entre painel e relatório do mesmo estudo (S4-W2-04). Lista vazia = coincidem. */
export function reconcile(indicators: StudyIndicators, report: StudyReport): string[] {
  const s = report.summary;
  const pairs: [string, number | null, number | null][] = [
    ['candidatos', indicators.candidates, s.candidates],
    ['incluídos', indicators.included, s.included],
    ['vagas', indicators.vacancies, s.vacancies],
    ['visitas realizadas', indicators.visitsRealized, s.visitsRealized],
    ['visitas pendentes', indicators.visitsPending, s.visitsPending],
    ['taxa de retirada', indicators.dropoutRate, s.dropoutRate],
  ];
  const sum = (rows: GroupCount[]) => rows.reduce((total, row) => total + row.count, 0);
  const differences = pairs.filter(([, a, b]) => a !== b).map(([label, a, b]) => `${label}: painel ${a}, relatório ${b}`);
  if (sum(report.recruitment) !== s.candidates) differences.push(`recrutamento: grupos somam ${sum(report.recruitment)}, candidatos ${s.candidates}`);
  return differences;
}

export const monitoringApi = { getIndicators, getReport, listPendingRequests, decideRequest };
