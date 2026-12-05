import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { AuthenticatedHttpClient } from '../api/http';
import {
  isParticipantWithdrawalRequest,
  participantWithdrawalService,
  withdrawalRequestMatchesParticipation,
  type ParticipantWithdrawalRequest,
} from './participantWithdrawalApi';
import type { ParticipantStudy } from '../studies/participantStudiesApi';

export type ParticipantWithdrawalState =
  | { kind: 'disabled' }
  | { kind: 'loading' }
  | { kind: 'success'; request: ParticipantWithdrawalRequest | null }
  | { kind: 'error'; message: string; previous: ParticipantWithdrawalRequest | null };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function useParticipantWithdrawal(
  client: AuthenticatedHttpClient | null,
  participation: ParticipantStudy | undefined,
) {
  const [state, setState] = useState<ParticipantWithdrawalState>(
    participantWithdrawalService.simulated ? { kind: 'loading' } : { kind: 'disabled' },
  );
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const generation = useRef(0);
  const sendingRef = useRef(false);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const refresh = useCallback(async () => {
    if (!participantWithdrawalService.simulated) {
      setState({ kind: 'disabled' });
      return;
    }
    if (!client || !participation) {
      setState({ kind: 'error', message: 'A participação selecionada não está disponível nesta sessão.', previous: null });
      return;
    }

    const operation = ++generation.current;
    const currentState = stateRef.current;
    const previous = currentState.kind === 'success' ? currentState.request
      : currentState.kind === 'error' ? currentState.previous : null;
    setRefreshing(true);
    if (!previous) setState({ kind: 'loading' });
    setSubmitError(null);
    try {
      const request = await participantWithdrawalService.getForParticipation(client, participation);
      if (operation !== generation.current) return;
      if (request && (!isParticipantWithdrawalRequest(request)
        || !withdrawalRequestMatchesParticipation(request, participation))) {
        throw new Error('O serviço retornou dados inválidos para esta participação.');
      }
      setState({ kind: 'success', request });
    } catch (error) {
      if (operation === generation.current) {
        setState({
          kind: 'error',
          message: errorMessage(error, 'Não foi possível consultar a solicitação. Tente novamente.'),
          previous,
        });
      }
    } finally {
      if (operation === generation.current) setRefreshing(false);
    }
  }, [client, participation]);

  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { generation.current += 1; };
  }, [refresh]));

  const submit = useCallback(async (reason: string) => {
    if (sendingRef.current || !client || !participation
      || participation.participationStatus !== 'Ativo'
      || state.kind !== 'success' || state.request !== null
      || !participantWithdrawalService.simulated) return;

    sendingRef.current = true;
    setSending(true);
    setSubmitError(null);
    const operation = ++generation.current;
    try {
      const request = await participantWithdrawalService.requestWithdrawal(
        client,
        participation,
        reason.trim() || null,
      );
      if (operation !== generation.current) return;
      if (!isParticipantWithdrawalRequest(request)
        || !withdrawalRequestMatchesParticipation(request, participation)
        || request.requestStatus !== 'Pendente'
        || request.participationStatus !== 'Ativo') {
        throw new Error('O serviço retornou uma resposta inválida para a solicitação.');
      }
      setState({ kind: 'success', request });
    } catch (error) {
      if (operation === generation.current) {
        setSubmitError(errorMessage(error, 'Não foi possível enviar sua solicitação. Tente novamente.'));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [client, participation, state]);

  return { state, refresh, refreshing, sending, submitError, submit };
}
