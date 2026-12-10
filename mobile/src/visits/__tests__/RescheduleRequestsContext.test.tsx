import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Pressable, Text } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import type { Visit } from '../participantVisitsApi';
import { RescheduleRequestsProvider, useRescheduleRequests } from '../RescheduleRequestsContext';

let mockAuth: ReturnType<typeof useAuth>;
let mockVisitState: {
  kind: 'success';
  visits: Visit[];
  blockedStudies: { pending: number; unverified: number };
};
const mockPost = jest.fn<(path: string, body: object) => Promise<unknown>>();

jest.mock('../../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../VisitsContext', () => ({ useVisits: () => ({ state: mockVisitState }) }));

const user = {
  id: 'participant-1',
  name: 'Participante',
  email: 'participant@example.test',
  phone: '',
  role: 'Participante' as const,
  status: 'Ativo' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const visitA: Visit = {
  id: 'visit-a',
  participationId: 'participation-a',
  studyId: 'study-a',
  studyTitle: 'Estudo A',
  plannedVisitName: 'Visita A',
  plannedVisitOrder: 1,
  scheduledAt: '2030-01-15T12:00:00.000Z',
  status: 'Agendada',
  realizedAt: null,
};

const visitB: Visit = {
  ...visitA,
  id: 'visit-b',
  participationId: 'participation-b',
  studyId: 'study-b',
  studyTitle: 'Estudo B',
  plannedVisitName: 'Visita B',
  scheduledAt: '2030-02-15T12:00:00.000Z',
};

const visitOtherParticipant: Visit = {
  ...visitA,
  id: 'visit-other-participant',
  participationId: 'participation-other',
  studyId: 'study-other',
  studyTitle: 'Estudo de outra pessoa',
};

function state(visits: Visit[]) {
  return { kind: 'success' as const, visits, blockedStudies: { pending: 0, unverified: 0 } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function Probe() {
  const { requestsByVisitId, requestReschedule } = useRescheduleRequests();
  return <>
    {[visitA, visitB, visitOtherParticipant].map(visit => {
      const request = requestsByVisitId[visit.id];
      return <Text key={visit.id} testID={`request-${visit.id}`}>
        {request ? `${request.response.requestStatus}|${request.response.scheduledDate}` : 'none'}
      </Text>;
    })}
    <Pressable accessibilityRole="button" onPress={() => void requestReschedule({
      scheduledVisitId: visitA.id,
      reason: 'Motivo do estudo A',
      suggestedDate: '2030-01-20',
    }).catch(() => {})}><Text>Solicitar A</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => void requestReschedule({
      scheduledVisitId: visitB.id,
      reason: 'Motivo do estudo B',
      suggestedDate: '2030-02-20',
    }).catch(() => {})}><Text>Solicitar B</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => void requestReschedule({
      scheduledVisitId: visitA.id,
      reason: 'Novo motivo do estudo A',
      suggestedDate: '2030-01-22',
    }).catch(() => {})}><Text>Solicitar A novamente</Text></Pressable>
  </>;
}

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2029-01-01T00:00:00.000Z'));
  mockVisitState = state([visitA, visitB]);
  mockPost.mockReset().mockImplementation(async (path, body) => {
    const scheduledVisitId = decodeURIComponent(path.split('/')[3]);
    const visit = mockVisitState.visits.find(item => item.id === scheduledVisitId)!;
    const suggestedDate = 'suggestedDate' in body && typeof body.suggestedDate === 'string'
      ? body.suggestedDate : '';
    const requestId = `${scheduledVisitId}-request`;
    const scheduledDate = visit.scheduledAt.slice(0, 10);
    return {
      requestId,
      scheduledVisitId,
      requestStatus: 'Pendente',
      scheduledDate,
      suggestedDate,
    };
  });
  mockAuth = {
    status: 'authenticated',
    user,
    client: { get: async () => [], post: mockPost },
    message: null,
    login: async () => {},
    logout: async () => {},
    retry: async () => {},
  };
});

describe('RescheduleRequestsProvider — estado devolvido pela API', () => {
  it('substitui o pedido local pela decisão de A e preserva o pedido pendente de B', async () => {
    const app = await render(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar A' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar B' }));

    expect(screen.getByTestId('request-visit-a').props.children).toBe('Pendente|2030-01-15');
    expect(screen.getByTestId('request-visit-b').props.children).toBe('Pendente|2030-02-15');
    expect(mockVisitState.visits[0].scheduledAt).toBe(visitA.scheduledAt);
    expect(mockVisitState.visits[1].scheduledAt).toBe(visitB.scheduledAt);

    await act(async () => {
      mockVisitState = state([
        {
          ...visitA,
          scheduledAt: '2030-01-20T12:00:00.000Z',
          latestRescheduleRequest: {
            requestId: 'visit-a-request',
            requestStatus: 'Aceita',
            suggestedDate: '2030-01-20',
          },
        },
        {
          ...visitB,
          latestRescheduleRequest: {
            requestId: 'request-b',
            requestStatus: 'Pendente',
            suggestedDate: '2030-02-20',
          },
        },
      ]);
      app.rerender(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    });

    expect(screen.getByTestId('request-visit-a').props.children).toBe('Aceita|2030-01-20');
    expect(screen.getByTestId('request-visit-b').props.children).toBe('Pendente|2030-02-15');

    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar A novamente' }));
    expect(mockPost).toHaveBeenCalledTimes(3);
  });

  it('substitui o estado local quando a API retorna recusa', async () => {
    const app = await render(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar A' }));
    expect(screen.getByTestId('request-visit-a').props.children).toBe('Pendente|2030-01-15');

    await act(async () => {
      mockVisitState = state([{
        ...visitA,
        latestRescheduleRequest: {
          requestId: 'visit-a-request',
          requestStatus: 'Recusada',
          suggestedDate: '2030-01-20',
        },
      }, visitB]);
      app.rerender(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    });

    expect(screen.getByTestId('request-visit-a').props.children).toBe('Recusada|2030-01-15');
  });

  it('remove pedido local quando a nova consulta declara que não há pedido', async () => {
    const app = await render(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar A' }));
    expect(screen.getByTestId('request-visit-a').props.children).toBe('Pendente|2030-01-15');

    await act(async () => {
      mockVisitState = state([{ ...visitA, latestRescheduleRequest: null }, visitB]);
      app.rerender(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    });

    expect(screen.getByTestId('request-visit-a').props.children).toBe('none');
  });

  it('ignora resposta de reagendamento atrasada após trocar de participante', async () => {
    const pending = deferred<unknown>();
    mockPost.mockReturnValueOnce(pending.promise);
    const app = await render(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);

    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar A' }));
    expect(mockPost).toHaveBeenCalledTimes(1);

    await act(async () => {
      mockAuth = {
        ...mockAuth,
        user: { ...user, id: 'participant-2', email: 'other@example.test' },
        client: { get: async () => [], post: mockPost },
      };
      mockVisitState = state([visitOtherParticipant]);
      app.rerender(<RescheduleRequestsProvider><Probe /></RescheduleRequestsProvider>);
    });

    expect(screen.getByTestId('request-visit-a').props.children).toBe('none');
    expect(screen.getByTestId('request-visit-other-participant').props.children).toBe('none');

    await act(async () => {
      pending.resolve({
        requestId: 'late-request',
        scheduledVisitId: visitA.id,
        requestStatus: 'Pendente',
        scheduledDate: '2030-01-15',
        suggestedDate: '2030-01-20',
      });
    });

    expect(screen.getByTestId('request-visit-a').props.children).toBe('none');
    expect(screen.getByTestId('request-visit-other-participant').props.children).toBe('none');
  });
});
