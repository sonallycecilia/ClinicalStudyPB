import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  createParticipantRescheduleService,
  isRescheduleRequestResponse,
  RescheduleRequestConflictError,
  RescheduleRequestFieldError,
  sameRescheduleRequest,
  validateRescheduleRequestForm,
  type CreateRescheduleRequest,
  type StoredRescheduleRequest,
} from './participantRescheduleApi';
import { useVisits } from './VisitsContext';
import { localDateKey } from './dateOnly';

const RescheduleRequestsContext = createContext<{
  requestsByVisitId: Record<string, StoredRescheduleRequest>;
  requestReschedule: (input: CreateRescheduleRequest) => Promise<StoredRescheduleRequest>;
} | null>(null);

export function RescheduleRequestsProvider({ children }: { children: ReactNode }) {
  const { user, status, client } = useAuth();
  const active = status === 'authenticated' && user?.role === 'Participante' && user.status === 'Ativo';
  const sessionKey = active && user ? `${user.id}:active` : `${status}:${user?.id ?? 'anonymous'}`;
  return <RescheduleRequestsSession key={sessionKey} active={active} client={client}>{children}</RescheduleRequestsSession>;
}

function RescheduleRequestsSession({ children, active, client }: {
  children: ReactNode;
  active: boolean;
  client: ReturnType<typeof useAuth>['client'];
}) {
  const { state: visitState } = useVisits();
  const generation = useRef(0);
  const sending = useRef(new Map<string, symbol>());
  const [requestsByVisitId, setRequestsByVisitId] = useState<Record<string, StoredRescheduleRequest>>({});

  useEffect(() => {
    const activeOperations = sending.current;
    return () => {
      generation.current += 1;
      activeOperations.clear();
    };
  }, []);

  const hydratedRequests = useMemo<Record<string, StoredRescheduleRequest>>(() => {
    const next: Record<string, StoredRescheduleRequest> = { ...requestsByVisitId };
    if (visitState.kind !== 'success') return next;
    for (const visit of visitState.visits) {
      if (!Object.prototype.hasOwnProperty.call(visit, 'latestRescheduleRequest')) continue;
      const latest = visit.latestRescheduleRequest;
      if (!latest || latest.requestStatus === 'Cancelada') {
        delete next[visit.id];
        continue;
      }
      if (latest.requestStatus === 'Pendente' || latest.requestStatus === 'Aceita' || latest.requestStatus === 'Recusada') {
        const scheduledDate = localDateKey(new Date(visit.scheduledAt));
        next[visit.id] = {
          input: { scheduledVisitId: visit.id, reason: '', suggestedDate: latest.suggestedDate ?? '' },
          response: {
            requestId: latest.requestId,
            scheduledVisitId: visit.id,
            requestStatus: latest.requestStatus,
            scheduledDate,
            suggestedDate: latest.suggestedDate ?? scheduledDate,
          },
          simulated: false,
        };
      }
    }
    return next;
  }, [requestsByVisitId, visitState]);

  const requestReschedule = useCallback(async (input: CreateRescheduleRequest) => {
    if (!active || !client) throw new Error('A sessão do participante não está disponível.');

    const visit = visitState.kind === 'success'
      ? visitState.visits.find(item => item.id === input.scheduledVisitId)
      : undefined;
    if (!visit || visit.status !== 'Agendada' || Date.parse(visit.scheduledAt) <= Date.now()) {
      throw new Error('Esta visita não está disponível para reagendamento.');
    }

    const normalizedInput = { ...input, reason: input.reason.trim() };
    const errors = validateRescheduleRequestForm({
      reason: normalizedInput.reason,
      suggestedDate: normalizedInput.suggestedDate,
      scheduledAt: visit.scheduledAt,
    });
    if (errors.reason) throw new RescheduleRequestFieldError('reason', errors.reason);
    if (errors.suggestedDate) throw new RescheduleRequestFieldError('suggestedDate', errors.suggestedDate);

    const existing = hydratedRequests[input.scheduledVisitId];
    if (existing) {
      if (existing.response.requestStatus === 'Pendente') {
        if (sameRescheduleRequest(existing.input, normalizedInput)) return existing;
        throw new RescheduleRequestConflictError();
      }
      // A decisão encerrada não bloqueia uma nova solicitação; o backend valida a nova pendência.
    }
    if (sending.current.has(input.scheduledVisitId)) {
      throw new RescheduleRequestConflictError('Já existe um pedido de reagendamento sendo enviado para esta visita.');
    }

    const operationToken = Symbol(input.scheduledVisitId);
    const operationGeneration = generation.current;
    sending.current.set(input.scheduledVisitId, operationToken);
    try {
      const service = createParticipantRescheduleService({
        demoEnabled: false,
        client,
        findVisit: scheduledVisitId => scheduledVisitId === visit.id ? visit : undefined,
      });
      const response = await service.createRequest(normalizedInput);
      if (operationGeneration !== generation.current) throw new Error('A sessão foi alterada. Tente novamente.');
      const scheduledDate = new Date(visit.scheduledAt);
      if (!isRescheduleRequestResponse(response)
        || String(response.scheduledVisitId) !== String(input.scheduledVisitId)
        || response.scheduledDate !== `${scheduledDate.getFullYear()}-${String(scheduledDate.getMonth() + 1).padStart(2, '0')}-${String(scheduledDate.getDate()).padStart(2, '0')}`
        || response.suggestedDate !== normalizedInput.suggestedDate) {
        throw new Error('O serviço retornou dados inválidos para o pedido. Tente novamente.');
      }

      const stored: StoredRescheduleRequest = {
        input: normalizedInput,
        response,
        simulated: service.simulated,
      };
      setRequestsByVisitId(previous => ({ ...previous, [input.scheduledVisitId]: stored }));
      return stored;
    } finally {
      if (sending.current.get(input.scheduledVisitId) === operationToken) {
        sending.current.delete(input.scheduledVisitId);
      }
    }
  }, [active, client, hydratedRequests, visitState]);

  const value = useMemo(() => ({ requestsByVisitId: hydratedRequests, requestReschedule }), [hydratedRequests, requestReschedule]);
  return <RescheduleRequestsContext.Provider value={value}>{children}</RescheduleRequestsContext.Provider>;
}

export function useRescheduleRequests() {
  const value = useContext(RescheduleRequestsContext);
  if (!value) throw new Error('useRescheduleRequests precisa de RescheduleRequestsProvider.');
  return value;
}
