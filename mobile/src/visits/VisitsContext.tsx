import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import type { AuthenticatedHttpClient } from '../api/http';
import { isVisitConfirmationResponse, participantVisitsService, type Visit, type VisitScope, visitsForScope } from './participantVisitsApi';
import { participantStudyConsentService } from '../consent/participantStudyConsentApi';
import {
  isDemoVisit,
  isParticipantVisitsDemoEnabled,
  participantVisitsDemoService,
  resetParticipantVisitsDemo,
} from './participantVisitsDemoApi';

type VisitState = { kind: 'loading' } | { kind: 'error'; message: string } | {
  kind: 'success'; visits: Visit[]; blockedStudies: { pending: number; unverified: number };
};
export type VisitConfirmationState = { kind: 'idle' } | { kind: 'sending' } | { kind: 'error'; message: string };
type ConfirmationStateOwner = {
  userId: string | undefined;
  client: AuthenticatedHttpClient | null;
  scope: VisitScope;
  active: boolean;
  scopeRevision: number;
};
type ConfirmationStateBucket = ConfirmationStateOwner & {
  states: Record<string, VisitConfirmationState>;
};
const emptyConfirmationStates: Record<string, VisitConfirmationState> = {};

function hasSameConfirmationOwner(bucket: ConfirmationStateBucket, owner: ConfirmationStateOwner) {
  return bucket.userId === owner.userId
    && bucket.client === owner.client
    && bucket.scope === owner.scope
    && bucket.active === owner.active
    && bucket.scopeRevision === owner.scopeRevision;
}

const VisitsContext = createContext<{
  state: VisitState; scope: VisitScope; setScope: (scope: VisitScope) => void;
  retry: () => void;
  confirmationStates: Record<string, VisitConfirmationState>;
  confirmAttendance: (visitId: string) => Promise<void>;
} | null>(null);

export function VisitsProvider({ children }: { children: ReactNode }) {
  const { user, status, client } = useAuth();
  const [scope, setScope] = useState<VisitScope>('upcoming');
  const [scopeRevision, setScopeRevision] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ user: typeof user; client: AuthenticatedHttpClient; scope: VisitScope; attempt: number; state: VisitState } | null>(null);
  const [confirmationStateBucket, setConfirmationStateBucket] = useState<ConfirmationStateBucket | null>(null);
  const operationGeneration = useRef(0);
  const sendingVisits = useRef(new Map<string, symbol>());
  const demoSessionRef = useRef<string | null>(null);
  const active = status === 'authenticated' && user?.role === 'Participante' && user.status === 'Ativo';
  const confirmationStateOwner = useMemo<ConfirmationStateOwner>(
    () => ({ userId: user?.id, client, scope, active, scopeRevision }),
    [active, client, scope, scopeRevision, user?.id],
  );
  const confirmationStates = confirmationStateBucket && hasSameConfirmationOwner(confirmationStateBucket, confirmationStateOwner)
    ? confirmationStateBucket.states
    : emptyConfirmationStates;
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    operationGeneration.current += 1;
    sendingVisits.current.clear();
    if (!active || !client) {
      if (isParticipantVisitsDemoEnabled()) resetParticipantVisitsDemo();
      demoSessionRef.current = null;
      return;
    }
    const demoSessionKey = `${user?.id ?? ''}:${client ? 'authenticated' : 'none'}`;
    if (isParticipantVisitsDemoEnabled() && demoSessionRef.current !== demoSessionKey) {
      resetParticipantVisitsDemo();
      demoSessionRef.current = demoSessionKey;
    }
    const sessionClient = client;
    let current = true;
    const save = (state: VisitState) => { if (current) setResult({ user, client, scope, attempt, state }); };
    async function load() {
      try {
        const demoEnabled = isParticipantVisitsDemoEnabled();
        const visitsService = demoEnabled ? participantVisitsDemoService : participantVisitsService;
        const visits = await visitsService.listForAuthenticatedParticipant(scope, sessionClient);
        // Local fictício solicitado para as visitas de demonstração da Bianca.
        const displayVisits = visits.map(visit => __DEV__
          && user?.email === 'bianca.oliveira@clinicalstudypb.test'
          && ['S3M05 Bianca — visita futura', 'S3M05 Bianca — visita realizada'].includes(visit.plannedVisitName)
          && !visit.location
          ? { ...visit, location: 'Centro de Pesquisa ClinicalStudyPB — João Pessoa/PB ' }
          : visit);
        const demoVisits = demoEnabled ? displayVisits.filter(isDemoVisit) : [];
        const realVisits = demoEnabled ? displayVisits.filter(visit => !isDemoVisit(visit)) : displayVisits;
        const studyIds = [...new Set(realVisits.map(visit => visit.studyId))];
        const consentResults = await Promise.all(studyIds.map(async studyId => {
          try {
            const consent = await participantStudyConsentService.getForStudy(sessionClient, studyId);
            return { studyId, accepted: consent.estado === 'aceito', verified: true };
          } catch {
            return { studyId, accepted: false, verified: false };
          }
        }));
        const acceptedStudies = new Set(consentResults.filter(result => result.accepted).map(result => result.studyId));
        const blockedStudies = {
          pending: consentResults.filter(result => result.verified && !result.accepted).length,
          unverified: consentResults.filter(result => !result.verified).length,
        };
        save({
          kind: 'success',
          visits: visitsForScope([
            ...demoVisits,
            ...realVisits.filter(visit => acceptedStudies.has(visit.studyId)),
          ], scope),
          blockedStudies,
        });
      } catch (reason) {
        save({ kind: 'error', message: reason instanceof Error ? reason.message : 'Não foi possível carregar suas visitas. Tente novamente.' });
      }
    }
    void load();
    return () => {
      current = false;
      setResult(previous => previous?.user === user && previous.client === sessionClient ? null : previous);
      setConfirmationStateBucket(previous => previous && hasSameConfirmationOwner(previous, confirmationStateOwner)
        ? null : previous);
    };
  }, [active, user, client, scope, attempt, confirmationStateOwner]);
  const state = useMemo<VisitState>(() => active && result?.user === user && result.client === client && result.scope === scope && result.attempt === attempt
    ? result.state : { kind: 'loading' }, [active, attempt, client, result, scope, user]);
  const changeScope = useCallback((nextScope: VisitScope) => {
    operationGeneration.current += 1;
    sendingVisits.current.clear();
    setScopeRevision(value => value + 1);
    setScope(nextScope);
  }, []);
  const confirmAttendance = useCallback(async (visitId: string) => {
    if (!client || sendingVisits.current.has(visitId)) return;
    const visit = result?.state.kind === 'success'
      ? result.state.visits.find(item => item.id === visitId)
      : undefined;
    if (!visit || visit.status !== 'Agendada' || Date.parse(visit.scheduledAt) <= Date.now()) {
      setConfirmationStateBucket(previous => ({
        ...confirmationStateOwner,
        states: {
          ...(previous && hasSameConfirmationOwner(previous, confirmationStateOwner) ? previous.states : {}),
          [visitId]: { kind: 'error', message: 'Não foi possível confirmar sua presença. Tente novamente.' },
        },
      }));
      return;
    }
    const generation = operationGeneration.current;
    const operationToken = Symbol(visitId);
    sendingVisits.current.set(visitId, operationToken);
    setConfirmationStateBucket(previous => ({
      ...confirmationStateOwner,
      states: {
        ...(previous && hasSameConfirmationOwner(previous, confirmationStateOwner) ? previous.states : {}),
        [visitId]: { kind: 'sending' },
      },
    }));
    try {
      const visitsService = isParticipantVisitsDemoEnabled()
        ? participantVisitsDemoService
        : participantVisitsService;
      const response = await visitsService.confirmAttendance(client, visitId);
      if (generation !== operationGeneration.current) return;
      if (!isVisitConfirmationResponse(response) || String(response.scheduledVisitId) !== String(visitId)) {
        throw new Error('O servidor retornou dados em formato inválido. Tente novamente.');
      }
      setResult(previous => {
        if (!previous || previous.state.kind !== 'success') return previous;
        return {
          ...previous,
          state: {
            ...previous.state,
            visits: previous.state.visits.map(item => item.id === visitId ? {
              ...item,
              status: 'Agendada',
              attendanceConfirmed: true,
              confirmedAt: response.confirmedAt,
            } : item),
          },
        };
      });
      setConfirmationStateBucket(previous => ({
        ...confirmationStateOwner,
        states: {
          ...(previous && hasSameConfirmationOwner(previous, confirmationStateOwner) ? previous.states : {}),
          [visitId]: { kind: 'idle' },
        },
      }));
    } catch {
      if (generation !== operationGeneration.current) return;
      const message = 'Não foi possível confirmar sua presença. Tente novamente.';
      setConfirmationStateBucket(previous => ({
        ...confirmationStateOwner,
        states: {
          ...(previous && hasSameConfirmationOwner(previous, confirmationStateOwner) ? previous.states : {}),
          [visitId]: { kind: 'error', message },
        },
      }));
      throw new Error(message);
    } finally {
      if (sendingVisits.current.get(visitId) === operationToken) {
        sendingVisits.current.delete(visitId);
      }
    }
  }, [client, confirmationStateOwner, result]);
  const value = useMemo(() => ({
    state,
    scope,
    setScope: changeScope,
    retry,
    confirmationStates,
    confirmAttendance,
  }), [state, scope, retry, confirmationStates, confirmAttendance, changeScope]);
  return <VisitsContext.Provider value={value}>{children}</VisitsContext.Provider>;
}

export function useVisits() {
  const value = useContext(VisitsContext);
  if (!value) throw new Error('useVisits precisa de VisitsProvider.');
  return value;
}