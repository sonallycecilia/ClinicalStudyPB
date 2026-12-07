import { act, renderHook, waitFor } from '@testing-library/react-native';
import { expect, it, jest } from '@jest/globals';
import { participantStudyConsentService, type ParticipantStudyConsent } from '../participantStudyConsentApi';
import { useParticipantStudyConsent } from '../useParticipantStudyConsent';
import type { AuthenticatedHttpClient } from '../../api/http';

jest.mock('expo-router', () => {
  const actual = jest.requireActual<typeof import('expo-router')>('expo-router');
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useFocusEffect: (effect: () => void | (() => void)) => React.useEffect(effect, [effect]),
  };
});
jest.mock('../participantStudyConsentApi', () => ({
  ...jest.requireActual<typeof import('../participantStudyConsentApi')>('../participantStudyConsentApi'),
  participantStudyConsentService: {
    getForStudy: jest.fn(),
    registerAcceptance: jest.fn(),
  },
}));

const studyId = 'study-1';
const clientA: AuthenticatedHttpClient = { get: async () => null, post: async () => null };
const clientB: AuthenticatedHttpClient = { get: async () => null, post: async () => null };
const accepted: ParticipantStudyConsent = {
  estudo_id: studyId, versao: '1.0', texto: 'Termo do estudo.', estado: 'aceito', aceito_em: '2026-11-26T12:00:00Z',
};
const pending: ParticipantStudyConsent = {
  estudo_id: studyId, versao: '1.0', texto: 'Termo do estudo.', estado: 'pendente',
};
const getForStudy = jest.mocked(participantStudyConsentService.getForStudy);

it('descarta o aceite exibido ao trocar de conta e consulta o servidor com a nova sessão', async () => {
  getForStudy.mockImplementation(async client => client === clientA ? accepted : pending);
  const hook = await renderHook(
    ({ client }: { client: AuthenticatedHttpClient }) => useParticipantStudyConsent(client, studyId),
    { initialProps: { client: clientA } },
  );
  await waitFor(() => expect(hook.result.current.state.kind).toBe('accepted'));

  await act(async () => hook.rerender({ client: clientB }));
  expect(hook.result.current.state.kind).not.toBe('accepted');
  await waitFor(() => expect(hook.result.current.state).toMatchObject({ kind: 'pending', consent: pending }));
  expect(getForStudy).toHaveBeenNthCalledWith(1, clientA, studyId);
  expect(getForStudy).toHaveBeenNthCalledWith(2, clientB, studyId);
});
