import { act, render, screen, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { useAuth, type User } from '../../auth/AuthContext';
import type { AuthenticatedHttpClient } from '../../api/http';
import { studies } from '../../../tests/fixtures/studies';
import type { ParticipantStudy } from '../participantStudiesApi';
import { useParticipantStudies } from '../useParticipantStudies';

let mockAuth: ReturnType<typeof useAuth>;
const mockListStudies = jest.fn<(client: AuthenticatedHttpClient) => Promise<ParticipantStudy[]>>();
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../participantStudiesApi', () => ({
  ...jest.requireActual<typeof import('../participantStudiesApi')>('../participantStudiesApi'),
  participantStudiesService: {
    listForAuthenticatedParticipant: (client: AuthenticatedHttpClient) => mockListStudies(client),
  },
}));

const userA: User = {
  id: 'participant-a',
  name: 'Participante A',
  email: 'a@example.test',
  phone: '',
  role: 'Participante',
  status: 'Ativo',
  createdAt: '2026-11-01T00:00:00.000Z',
};
const clientA: AuthenticatedHttpClient = { get: async () => [], post: async () => ({}) };
const clientB: AuthenticatedHttpClient = { get: async () => [], post: async () => ({}) };
const studyA = { ...studies[0]!, study: { ...studies[0]!.study, title: 'Estudo da conta A' } };
const studyB = { ...studies[0]!, participationId: 'participation-b', study: { ...studies[0]!.study, id: 'study-b', title: 'Estudo da conta B' } };

function authFor(user: User, client: AuthenticatedHttpClient): ReturnType<typeof useAuth> {
  return {
    status: 'authenticated',
    user,
    client,
    message: null,
    login: async () => {},
    logout: async () => {},
    retry: async () => {},
  };
}

function Probe() {
  const { state } = useParticipantStudies();
  return <Text>{state.kind === 'success' ? state.studies.map(item => item.study.title).join(',') : state.kind}</Text>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => {
  mockAuth = authFor(userA, clientA);
  mockListStudies.mockReset();
});

describe('useParticipantStudies session isolation', () => {
  it('clears private results and ignores a pending response after logout and account switch', async () => {
    const pendingA = deferred<ParticipantStudy[]>();
    mockListStudies.mockReturnValueOnce(pendingA.promise).mockResolvedValueOnce([studyB]);
    const app = await render(<Probe />);
    expect(screen.getByText('loading')).toBeTruthy();

    await act(async () => {
      mockAuth = {
        ...mockAuth,
        status: 'unauthenticated',
        user: null,
        client: null,
      };
      app.rerender(<Probe />);
    });
    expect(screen.getByText('loading')).toBeTruthy();

    await act(async () => {
      mockAuth = authFor({ ...userA, id: 'participant-b', name: 'Participante B' }, clientB);
      app.rerender(<Probe />);
    });
    await waitFor(() => expect(screen.getByText('Estudo da conta B')).toBeTruthy());

    await act(async () => { pendingA.resolve([studyA]); });
    expect(screen.getByText('Estudo da conta B')).toBeTruthy();
    expect(screen.queryByText('Estudo da conta A')).toBeNull();
  });
});
