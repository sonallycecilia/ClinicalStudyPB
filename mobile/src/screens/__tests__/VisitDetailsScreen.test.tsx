import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { router } from 'expo-router';
import type { Visit } from '../../visits/participantVisitsApi';
import type { StoredRescheduleRequest } from '../../visits/participantRescheduleApi';
import { visitActionPath } from '../../visits/paths';
import VisitDetailsScreen from '../VisitDetailsScreen';

let mockVisits: Visit[] = [];
let mockRequests: Record<string, StoredRescheduleRequest> = {};

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'visit-1' }),
}));
jest.mock('../../components/DashboardScaffold', () => ({
  DashboardScaffold: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('../../components/Icon', () => ({ Icon: () => null }));
jest.mock('../../visits/VisitsContext', () => ({
  useVisits: () => ({ state: { kind: 'success', visits: mockVisits } }),
}));
jest.mock('../../visits/RescheduleRequestsContext', () => ({
  useRescheduleRequests: () => ({ requestsByVisitId: mockRequests }),
}));

const scheduled: Visit = {
  id: 'visit-1',
  participationId: 'participation-1',
  studyId: 'study-1',
  studyTitle: 'Qualidade do sono',
  plannedVisitName: 'Consulta inicial',
  plannedVisitOrder: 1,
  scheduledAt: '2027-01-10T13:00:00.000Z',
  status: 'Agendada',
  realizedAt: null,
  attendanceConfirmed: false,
  confirmedAt: null,
};

const pendingReschedule: StoredRescheduleRequest = {
  input: { scheduledVisitId: 'visit-1', reason: 'Conflito de agenda', suggestedDate: '2027-01-15' },
  response: {
    requestId: 7, scheduledVisitId: 'visit-1', requestStatus: 'Pendente',
    scheduledDate: '2027-01-10', suggestedDate: '2027-01-15',
  },
  simulated: false,
};

beforeEach(() => {
  mockVisits = [scheduled];
  mockRequests = {};
  jest.mocked(router.push).mockReset();
});

describe('Detalhes da visita — ações do participante (DF-09)', () => {
  it('oferece confirmação e reagendamento sem o aviso residual de funcionalidade em desenvolvimento', async () => {
    await render(<VisitDetailsScreen />);

    expect(screen.getByRole('button', { name: 'Confirmar presença' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Solicitar reagendamento' })).toBeTruthy();
    expect(screen.queryByText('Funcionalidade em desenvolvimento')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));
    expect(router.push).toHaveBeenCalledWith(visitActionPath('visit-1', 'confirmar'));
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar reagendamento' }));
    expect(router.push).toHaveBeenLastCalledWith(visitActionPath('visit-1', 'reagendar'));
  });

  it('mostra a presença confirmada e mantém o reagendamento disponível', async () => {
    mockVisits = [{ ...scheduled, attendanceConfirmed: true, confirmedAt: '2027-01-05T12:00:00.000Z' }];
    await render(<VisitDetailsScreen />);

    expect(screen.getByText('Presença confirmada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar presença' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Solicitar reagendamento' })).toBeTruthy();
    expect(screen.queryByText('Funcionalidade em desenvolvimento')).toBeNull();
  });

  it('mantém a orientação do pedido de reagendamento pendente e oculta um novo pedido', async () => {
    mockRequests = { 'visit-1': pendingReschedule };
    await render(<VisitDetailsScreen />);

    expect(screen.getByText('Pedido de reagendamento pendente')).toBeTruthy();
    expect(screen.getByText('A visita original continua agendada até a decisão da equipe.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Solicitar reagendamento' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar presença' })).toBeTruthy();
    expect(screen.queryByText('Funcionalidade em desenvolvimento')).toBeNull();
  });

  it('não mostra ações nem o aviso residual em visita já realizada', async () => {
    mockVisits = [{ ...scheduled, status: 'Realizada', realizedAt: '2027-01-10T14:00:00.000Z' }];
    await render(<VisitDetailsScreen />);

    expect(screen.queryByRole('button', { name: 'Confirmar presença' })).toBeNull();
    expect(screen.queryByText('Funcionalidade em desenvolvimento')).toBeNull();
  });
});
