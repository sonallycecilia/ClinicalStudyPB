import { isRecord } from '../api/validation';
import type { Visit } from './participantVisitsApi';
import { isDateKey, localDateKey } from './dateOnly';
import { isDemoVisit } from './participantVisitsDemoApi';

let nextDemoRequestId = 81;

export interface CreateRescheduleRequest {
  scheduledVisitId: string;
  reason: string;
  suggestedDate: string;
}

export interface RescheduleRequestResponse {
  requestId: number;
  scheduledVisitId: string | number;
  requestStatus: 'Pendente';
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
    && Number.isInteger(value.requestId)
    && Number(value.requestId) > 0
    && ((typeof value.scheduledVisitId === 'string' && value.scheduledVisitId.trim().length > 0)
      || (typeof value.scheduledVisitId === 'number' && Number.isInteger(value.scheduledVisitId) && value.scheduledVisitId > 0))
    && value.requestStatus === 'Pendente'
    && isDateKey(value.scheduledDate)
    && isDateKey(value.suggestedDate);
}

export function rescheduleErrorDetails(error: unknown): { message: string; field?: RescheduleFormField } {
  const candidate = error instanceof Error
    ? error as Error & { campo?: unknown; field?: unknown; mensagem?: unknown }
    : isRecord(error) ? error : {};
  const fieldValue = candidate.campo ?? candidate.field;
  const field = fieldValue === 'reason' || fieldValue === 'suggestedDate' ? fieldValue : undefined;
  const message = typeof candidate.mensagem === 'string' ? candidate.mensagem
    : error instanceof Error ? error.message
      : 'Não foi possível enviar a solicitação. Tente novamente.';
  return { message, ...(field ? { field } : {}) };
}

export function createParticipantRescheduleService(options: {
  demoEnabled: boolean;
  findVisit: (scheduledVisitId: string) => Visit | undefined;
}): RescheduleRequestsService {
  const pending = new Map<string, { input: CreateRescheduleRequest; response: RescheduleRequestResponse }>();
  const inFlight = new Map<string, { input: CreateRescheduleRequest; promise: Promise<RescheduleRequestResponse> }>();
  const simulated = __DEV__ && options.demoEnabled;

  return {
    simulated,
    async createRequest(input) {
      if (!simulated) throw new Error('A solicitação de reagendamento local está desabilitada.');

      const visit = options.findVisit(input.scheduledVisitId);
      if (!visit || !isDemoVisit(visit)) {
        throw new Error('A simulação está disponível somente para a visita demonstrativa.');
      }

      const existing = pending.get(input.scheduledVisitId);
      if (existing) {
        if (existing.input.reason === input.reason && existing.input.suggestedDate === input.suggestedDate) {
          return existing.response;
        }
        throw new RescheduleRequestConflictError();
      }

      const current = inFlight.get(input.scheduledVisitId);
      if (current) {
        if (current.input.reason === input.reason && current.input.suggestedDate === input.suggestedDate) {
          return current.promise;
        }
        throw new RescheduleRequestConflictError('Já existe um pedido de reagendamento sendo enviado para esta visita.');
      }

      const validationErrors = validateRescheduleRequestForm({
        reason: input.reason,
        suggestedDate: input.suggestedDate,
        scheduledAt: visit.scheduledAt,
      });
      if (validationErrors.reason) throw new RescheduleRequestFieldError('reason', validationErrors.reason);
      if (validationErrors.suggestedDate) throw new RescheduleRequestFieldError('suggestedDate', validationErrors.suggestedDate);

      const requestInput = { ...input, reason: input.reason.trim() };
      const promise = (async () => {
        await new Promise(resolve => setTimeout(resolve, 350));
        const response: RescheduleRequestResponse = {
          requestId: nextDemoRequestId++,
          scheduledVisitId: visit.id,
          requestStatus: 'Pendente',
          scheduledDate: localDateKey(new Date(visit.scheduledAt)),
          suggestedDate: requestInput.suggestedDate,
        };
        pending.set(visit.id, { input: requestInput, response });
        return response;
      })();
      const entry = { input: requestInput, promise };
      inFlight.set(visit.id, entry);
      try {
        return await promise;
      } finally {
        if (inFlight.get(visit.id) === entry) inFlight.delete(visit.id);
      }
    },
  };
}

export function sameRescheduleRequest(a: CreateRescheduleRequest, b: CreateRescheduleRequest) {
  return a.reason === b.reason && a.suggestedDate === b.suggestedDate;
}

