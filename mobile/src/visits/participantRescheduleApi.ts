import { isRecord } from '../api/validation';
import type { Visit } from './participantVisitsApi';
import { isDateKey, localDateKey } from './dateOnly';
import type { AuthenticatedHttpClient } from '../api/http';

export interface CreateRescheduleRequest {
  scheduledVisitId: string;
  reason: string;
  suggestedDate: string;
}

export interface RescheduleRequestResponse {
  requestId: number | string;
  scheduledVisitId: string | number;
  requestStatus: 'Pendente' | 'Aceita' | 'Recusada' | 'Cancelada';
  scheduledDate: string;
  suggestedDate: string;
}

export interface StoredRescheduleRequest {
  input: CreateRescheduleRequest;
  response: RescheduleRequestResponse;
  simulated: boolean;
}

export type RescheduleFormField = 'reason' | 'suggestedDate';
export type RescheduleFormErrors = Partial<Record<RescheduleFormField, string>>;

export interface RescheduleRequestsService {
  readonly simulated: boolean;
  createRequest(input: CreateRescheduleRequest): Promise<unknown>;
}

export class RescheduleRequestConflictError extends Error {
  readonly status = 409;

  constructor(message = 'Já existe um pedido de reagendamento pendente para esta visita.') {
    super(message);
    this.name = 'RescheduleRequestConflictError';
  }
}

export class RescheduleRequestFieldError extends Error {
  constructor(public readonly field: RescheduleFormField, message: string) {
    super(message);
    this.name = 'RescheduleRequestFieldError';
  }
}

export function validateRescheduleRequestForm(input: {
  reason: string;
  suggestedDate: string;
  scheduledAt: string;
  today?: Date;
}): RescheduleFormErrors {
  const errors: RescheduleFormErrors = {};
  const reason = input.reason.trim();
  const todayKey = localDateKey(input.today ?? new Date());

  if (!reason) errors.reason = 'Informe o motivo do pedido.';

  if (!isDateKey(input.suggestedDate)) {
    errors.suggestedDate = 'Selecione uma nova data.';
  } else if (input.suggestedDate <= todayKey) {
    errors.suggestedDate = 'A nova data deve ser posterior a hoje.';
  } else if (input.suggestedDate === localDateKey(new Date(input.scheduledAt))) {
    errors.suggestedDate = 'A nova data deve ser diferente da data vigente.';
  }

  return errors;
}

export function isRescheduleRequestResponse(value: unknown): value is RescheduleRequestResponse {
  return isRecord(value)
    && ((typeof value.requestId === 'string' && value.requestId.trim().length > 0)
      || (typeof value.requestId === 'number' && Number.isInteger(value.requestId) && value.requestId > 0))
    && ((typeof value.scheduledVisitId === 'string' && value.scheduledVisitId.trim().length > 0)
      || (typeof value.scheduledVisitId === 'number' && Number.isInteger(value.scheduledVisitId) && value.scheduledVisitId > 0))
    && ['Pendente', 'Aceita', 'Recusada', 'Cancelada'].includes(value.requestStatus as string)
    && isDateKey(value.scheduledDate)
    && isDateKey(value.suggestedDate);
}

export function rescheduleErrorDetails(error: unknown): { message: string; field?: RescheduleFormField } {
  const candidate = isRecord(error)
    ? error
    : error instanceof Error && 'data' in error && isRecord((error as Error & { data?: unknown }).data)
      ? (error as Error & { data: Record<string, unknown> }).data
      : error instanceof Error
        ? error as unknown as Record<string, unknown>
        : {};
  const fieldValue = candidate.campo ?? candidate.field;
  const field = fieldValue === 'reason' || fieldValue === 'suggestedDate' ? fieldValue : undefined;
  const message = typeof candidate.mensagem === 'string' ? candidate.mensagem
    : error instanceof Error ? error.message
      : 'Não foi possível enviar a solicitação. Tente novamente.';
  return { message, ...(field ? { field } : {}) };
}

export function createParticipantRescheduleService(options: {
  demoEnabled: boolean;
  client?: AuthenticatedHttpClient;
  findVisit: (scheduledVisitId: string) => Visit | undefined;
}): RescheduleRequestsService {
  const simulated = false;

  return {
    simulated,
    async createRequest(input) {
      const visit = options.findVisit(input.scheduledVisitId);
      if (!options.client) throw new Error('A sessão do participante não está disponível.');
      if (!visit) throw new Error('Esta visita não está disponível para reagendamento.');
      const validationErrors = validateRescheduleRequestForm({
        reason: input.reason,
        suggestedDate: input.suggestedDate,
        scheduledAt: visit.scheduledAt,
      });
      if (validationErrors.reason) throw new RescheduleRequestFieldError('reason', validationErrors.reason);
      if (validationErrors.suggestedDate) throw new RescheduleRequestFieldError('suggestedDate', validationErrors.suggestedDate);
      const data = await options.client.post(
        `/me/visits/${encodeURIComponent(input.scheduledVisitId)}/reschedule-requests`,
        { reason: input.reason.trim(), suggestedDate: input.suggestedDate },
      );
      if (!isRescheduleRequestResponse(data)
        || String(data.scheduledVisitId) !== String(input.scheduledVisitId)
        || data.suggestedDate !== input.suggestedDate) {
        throw new Error('O serviço retornou dados inválidos para o pedido. Tente novamente.');
      }
      return data;
    },
  };
}

export function sameRescheduleRequest(a: CreateRescheduleRequest, b: CreateRescheduleRequest) {
  return a.reason === b.reason && a.suggestedDate === b.suggestedDate;
}

