import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { AuthenticatedHttpClient } from '../api/http';
import { participantStudyConsentService, type ParticipantStudyConsent } from './participantStudyConsentApi';

export type ParticipantStudyConsentState = { kind: 'loading' }
  | { kind: 'pending'; consent: ParticipantStudyConsent }
  | { kind: 'sending'; consent: ParticipantStudyConsent }
  | { kind: 'accepted'; consent: ParticipantStudyConsent }
  | { kind: 'confirmed'; consent: ParticipantStudyConsent }
  | { kind: 'error'; consent?: ParticipantStudyConsent };

export function useParticipantStudyConsent(client: AuthenticatedHttpClient | null, studyId: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    client: AuthenticatedHttpClient; studyId: string; attempt: number; state: ParticipantStudyConsentState;
  } | null>(null);
  const busy = useRef(false);
  const active = client !== null && studyId !== undefined;

  useFocusEffect(useCallback(() => {
    if (!active || !client || !studyId) return undefined;
    let current = true;
    void participantStudyConsentService.getForStudy(client, studyId).then(
      consent => {
        if (current) setResult({
          client, studyId, attempt,
          state: consent.estado === 'aceito' ? { kind: 'accepted', consent } : { kind: 'pending', consent },
        });
      },
      () => {
        if (current) setResult({ client, studyId, attempt, state: { kind: 'error' } });
      },
    );
    return () => { current = false; };
  }, [active, client, studyId, attempt]));

  const state = useMemo<ParticipantStudyConsentState>(() => active && client && studyId
    && result?.client === client && result.studyId === studyId && result.attempt === attempt
    ? result.state : { kind: 'loading' }, [active, attempt, client, result, studyId]);

  const retry = useCallback(() => {
    if (!busy.current) setAttempt(value => value + 1);
  }, []);

  const accept = useCallback(async () => {
    if (!client || !studyId || state.kind !== 'pending' || busy.current) return;
    busy.current = true;
    const consent = state.consent;
    setResult({ client, studyId, attempt, state: { kind: 'sending', consent } });
    try {
      const registration = await participantStudyConsentService.registerAcceptance(client, studyId, consent.versao);
      const confirmed: ParticipantStudyConsent = { ...consent, estado: 'aceito', aceito_em: registration.aceito_em };
      setResult({ client, studyId, attempt, state: { kind: 'confirmed', consent: confirmed } });
    } catch {
      try {
        const latest = await participantStudyConsentService.getForStudy(client, studyId);
        if (latest.estado === 'aceito' && latest.versao === consent.versao) {
          setResult({ client, studyId, attempt, state: { kind: 'confirmed', consent: latest } });
        } else {
          setResult({ client, studyId, attempt, state: { kind: 'error', consent: latest } });
        }
      } catch {
        setResult({ client, studyId, attempt, state: { kind: 'error', consent } });
      }
    } finally {
      busy.current = false;
    }
  }, [attempt, client, state, studyId]);

  return { state, retry, accept };
}
