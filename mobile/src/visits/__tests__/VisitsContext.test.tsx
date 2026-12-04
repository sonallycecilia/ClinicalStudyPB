import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { Pressable, Text } from 'react-native';
import { useAuth } from '../../auth/AuthContext';
import { VisitsProvider, useVisits } from '../VisitsContext';
import { type Visit, type VisitScope } from '../participantVisitsApi';
import { visits } from '../../../tests/fixtures/visits';

let mockAuth: ReturnType<typeof useAuth>;
let mockDemoEnabled = false;
const mockList = jest.fn<(scope: VisitScope) => Promise<Visit[]>>();
const mockDemoList = jest.fn<(scope: VisitScope) => Promise<Visit[]>>();
const mockConfirm = jest.fn<(client: unknown, visitId: string) => Promise<unknown>>();
const mockGetConsent = jest.fn<(client: unknown, studyId: string) => Promise<{
  estudo_id: string; versao: string; texto: string; estado: 'aceito' | 'pendente'; aceito_em: string | null;
}>>();
jest.mock('../../auth/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../participantVisitsApi', () => ({
  ...jest.requireActual<typeof import('../participantVisitsApi')>('../participantVisitsApi'),
  participantVisitsService: {
    listForAuthenticatedParticipant: (scope: VisitScope) => mockList(scope),
    confirmAttendance: (client: unknown, visitId: string) => mockConfirm(client, visitId),
  },
}));
jest.mock('../participantVisitsDemoApi', () => ({
  ...jest.requireActual<typeof import('../participantVisitsDemoApi')>('../participantVisitsDemoApi'),
  isParticipantVisitsDemoEnabled: () => mockDemoEnabled,
  isDemoVisit: (visit: Visit) => visit.id === 'demo-mob-confirmation-001' && visit.studyId === 'demo-mob-study-001',
  participantVisitsDemoService: {
    listForAuthenticatedParticipant: (scope: VisitScope) => mockDemoList(scope),
    confirmAttendance: (client: unknown, visitId: string) => mockConfirm(client, visitId),
  },
}));
jest.mock('../../consent/participantStudyConsentApi', () => ({
  ...jest.requireActual<typeof import('../../consent/participantStudyConsentApi')>('../../consent/participantStudyConsentApi'),
  participantStudyConsentService: {
    getForStudy: (client: unknown, studyId: string) => mockGetConsent(client, studyId),
    registerAcceptance: jest.fn(),
  },
}));
const user = { id: 'participant-1', name: 'Ana Costa', email: 'ana@example.test', role: 'Participante' as const, status: 'Ativo' as const, phone: '', createdAt: '' };
function Probe() {
  const { state, setScope, confirmAttendance, confirmationStates } = useVisits();
  const confirmationError = confirmationStates[visits[0].id];
  return <><Text>{state.kind}</Text>{state.kind === 'success' && state.visits.map(visit => <Text key={visit.id}>{visit.plannedVisitName}</Text>)}
    {state.kind === 'success' && state.visits.map(visit => <Text key={`confirm-${visit.id}`}>{visit.attendanceConfirmed ? `Confirmada|${visit.status}|${visit.confirmedAt}` : `Nao confirmada|${visit.status}`}</Text>)}
    <Text testID="blocked-studies">{state.kind === 'success' ? `${state.blockedStudies.pending}|${state.blockedStudies.unverified}` : 'unavailable'}</Text>
    <Text testID="confirmation-state">{confirmationStates[visits[0].id]?.kind ?? 'idle'}</Text>
    {confirmationError?.kind === 'error' && <Text>{confirmationError.message}</Text>}
    {state.kind === 'success' && <Pressable accessibilityRole="button" onPress={() => void confirmAttendance(visits[0].id).catch(() => {})}><Text>Confirmar visita</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={() => setScope('history')}><Text>Histórico</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={() => setScope('upcoming')}><Text>Próximas</Text></Pressable></>;
}
function deferred() {
  let resolve!: (visits: Visit[]) => void;
  const promise = new Promise<Visit[]>(done => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-22T12:00:00Z'));
  mockAuth = { status: 'authenticated', user, client: { get: async () => [], post: async () => ({}) }, message: null, login: async () => {}, logout: async () => {}, retry: async () => {} };
  mockList.mockReset();
  mockDemoEnabled = false;
  mockDemoList.mockReset();
  mockConfirm.mockReset();
  mockGetConsent.mockReset().mockImplementation(async (_client, studyId) => ({
    estudo_id: studyId,
    versao: '1.0',
    texto: 'Termo de teste.',
    estado: 'aceito',
    aceito_em: '2026-11-26T12:00:00.000Z',
  }));
});
afterEach(() => { jest.restoreAllMocks(); });

it('descarta respostas de uma sessão anterior e oculta dados ao bloquear a sessão', async () => {
  const old = deferred();
  mockList.mockReturnValueOnce(old.promise).mockResolvedValueOnce([{ ...visits[0], plannedVisitName: 'Visita da nova conta' }]);
  const app = await render(<VisitsProvider><Probe /></VisitsProvider>);
  expect(screen.getByText('loading')).toBeTruthy();
  await act(async () => {
    mockAuth = { ...mockAuth, user: { ...user, id: 'participant-2' } };
    app.rerender(<VisitsProvider><Probe /></VisitsProvider>);
  });
  expect(await screen.findByText('Visita da nova conta')).toBeTruthy();
  await act(async () => { old.resolve([visits[0]]); });
  expect(screen.queryByText(visits[0].plannedVisitName)).toBeNull();
  await act(async () => {
    mockAuth = { ...mockAuth, status: 'verifying', user: null };
    app.rerender(<VisitsProvider><Probe /></VisitsProvider>);
  });
  expect(screen.queryByText('Visita da nova conta')).toBeNull();
  expect(mockList).toHaveBeenCalledTimes(2);
});

it('ignora a resposta antiga ao trocar o escopo', async () => {
  const upcoming = deferred();
  mockList.mockReturnValueOnce(upcoming.promise).mockResolvedValueOnce([visits[3]]);
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Histórico' }));
  expect(await screen.findByText(visits[3].plannedVisitName)).toBeTruthy();
  await act(async () => { upcoming.resolve([visits[0]]); });
  expect(screen.queryByText(visits[0].plannedVisitName)).toBeNull();
  expect(mockList.mock.calls.map(call => call[0])).toEqual(['upcoming', 'history']);
});

it('exibe erro quando o serviço está indisponível, sem substituir por dados locais', async () => {
  mockList.mockRejectedValue(new Error('Serviço indisponível'));
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  expect(await screen.findByText('error')).toBeTruthy();
  expect(mockList).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(visits[0].plannedVisitName)).toBeNull();
});

it('confirma presença sem alterar o status e bloqueia duplo disparo', async () => {
  let resolve!: (value: unknown) => void;
  mockList.mockResolvedValue([visits[0]]);
  mockConfirm.mockReturnValue(new Promise(done => { resolve = done; }));
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' }));
    fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' }));
  });
  expect(mockConfirm).toHaveBeenCalledTimes(1);
  await act(async () => { resolve({
    scheduledVisitId: 1,
    scheduledDate: '2026-11-29',
    status: 'Agendada',
    attendanceConfirmed: true,
    confirmedAt: '2026-11-22T12:30:00.000Z',
  }); });
  expect(await screen.findByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeTruthy();
});

it('mantém a visita não confirmada após falha e permite nova tentativa', async () => {
  mockList.mockResolvedValue([visits[0]]);
  mockConfirm.mockRejectedValueOnce(new Error('falha')).mockResolvedValueOnce({
    scheduledVisitId: 1,
    scheduledDate: '2026-11-29',
    status: 'Agendada',
    attendanceConfirmed: true,
    confirmedAt: '2026-11-22T12:30:00.000Z',
  });
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  await fireEvent.press(await screen.findByRole('button', { name: 'Confirmar visita' }));
  expect(await screen.findByText('Não foi possível confirmar sua presença. Tente novamente.')).toBeTruthy();
  expect(screen.getByText('Nao confirmada|Agendada')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' }));
  expect(await screen.findByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeTruthy();
  expect(mockConfirm).toHaveBeenCalledTimes(2);
});

it('recupera confirmação enviada por uma nova listagem', async () => {
  mockList.mockResolvedValue([{ ...visits[0], attendanceConfirmed: true, confirmedAt: '2026-11-22T12:30:00.000Z' }]);
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  expect(await screen.findByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeTruthy();
});

it('ignora resposta pendente após trocar o escopo', async () => {
  let resolve!: (value: unknown) => void;
  mockList.mockImplementationOnce(async () => [visits[0]])
    .mockResolvedValueOnce([visits[3]]);
  mockConfirm.mockReturnValue(new Promise(done => { resolve = done; }));
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' })); });
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Histórico' })); });
  await screen.findByText(visits[3].plannedVisitName);
  await act(async () => { resolve({
    scheduledVisitId: 1,
    scheduledDate: '2026-11-29',
    status: 'Agendada',
    attendanceConfirmed: true,
    confirmedAt: '2026-11-22T12:30:00.000Z',
  }); });
  expect(screen.queryByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeNull();
});

it('ignora resposta pendente após logout', async () => {
  let resolve!: (value: unknown) => void;
  mockList.mockResolvedValue([visits[0]]);
  mockConfirm.mockReturnValue(new Promise(done => { resolve = done; }));
  const app = await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' })); });
  await act(async () => {
    mockAuth = { ...mockAuth, status: 'verifying', user: null };
    app.rerender(<VisitsProvider><Probe /></VisitsProvider>);
  });
  await act(async () => { resolve({
    scheduledVisitId: 1,
    scheduledDate: '2026-11-29',
    status: 'Agendada',
    attendanceConfirmed: true,
    confirmedAt: '2026-11-22T12:30:00.000Z',
  }); });
  expect(screen.queryByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeNull();
});

it('uma operação antiga não libera o bloqueio de confirmação da nova sessão', async () => {
  let resolveOld!: (value: unknown) => void;
  let resolveCurrent!: (value: unknown) => void;
  mockList.mockResolvedValue([visits[0]]);
  mockConfirm
    .mockReturnValueOnce(new Promise(done => { resolveOld = done; }))
    .mockReturnValueOnce(new Promise(done => { resolveCurrent = done; }));
  const app = await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' })); });
  expect(screen.getByTestId('confirmation-state').props.children).toBe('sending');

  await act(async () => {
    mockAuth = {
      ...mockAuth,
      user: { ...user, id: 'participant-2' },
      client: { get: async () => [], post: async () => ({}) },
    };
    app.rerender(<VisitsProvider><Probe /></VisitsProvider>);
  });
  await screen.findByText('Nao confirmada|Agendada');
  expect(screen.getByTestId('confirmation-state').props.children).toBe('idle');
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' })); });
  expect(mockConfirm).toHaveBeenCalledTimes(2);

  await act(async () => { resolveOld({
    scheduledVisitId: 1, scheduledDate: '2026-11-29', status: 'Agendada',
    attendanceConfirmed: true, confirmedAt: '2026-11-22T12:30:00.000Z',
  }); });
  expect(screen.getByTestId('confirmation-state').props.children).toBe('sending');
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' })); });
  expect(mockConfirm).toHaveBeenCalledTimes(2);

  await act(async () => { resolveCurrent({
    scheduledVisitId: 1, scheduledDate: '2026-11-29', status: 'Agendada',
    attendanceConfirmed: true, confirmedAt: '2026-11-22T12:31:00.000Z',
  }); });
  expect(await screen.findByText('Confirmada|Agendada|2026-11-22T12:31:00.000Z')).toBeTruthy();
});

it('descarta erro local ao trocar o escopo', async () => {
  mockList.mockResolvedValue([visits[0], visits[3]]);
  mockConfirm.mockRejectedValueOnce(new Error('falha'));
  await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar visita' }));
  expect(await screen.findByText('Não foi possível confirmar sua presença. Tente novamente.')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Histórico' }));
  await screen.findByText(visits[3].plannedVisitName);
  expect(screen.getByTestId('confirmation-state').props.children).toBe('idle');
  expect(screen.queryByText('Não foi possível confirmar sua presença. Tente novamente.')).toBeNull();
});

it('usa confirmação válida devolvida pela nova sessão sem apagar seus dados', async () => {
  mockList
    .mockResolvedValueOnce([visits[0]])
    .mockResolvedValueOnce([{ ...visits[0], attendanceConfirmed: true, confirmedAt: '2026-11-22T12:30:00.000Z' }]);
  const app = await render(<VisitsProvider><Probe /></VisitsProvider>);
  await screen.findByText('Nao confirmada|Agendada');
  await act(async () => {
    mockAuth = {
      ...mockAuth,
      user: { ...user, id: 'participant-2' },
      client: { get: async () => [], post: async () => ({}) },
    };
    app.rerender(<VisitsProvider><Probe /></VisitsProvider>);
  });
  expect(await screen.findByText('Confirmada|Agendada|2026-11-22T12:30:00.000Z')).toBeTruthy();
});

it('exibe visita demo sem consultar o consentimento fictício', async () => {
  mockDemoEnabled = true;
  mockDemoList.mockResolvedValue([{
    ...visits[0],
    id: 'demo-mob-confirmation-001',
    studyId: 'demo-mob-study-001',
    studyTitle: 'Estudo Demonstrativo de Teste Mobile',
    plannedVisitName: 'Visita prevista de demonstração',
  }]);

  await render(<VisitsProvider><Probe /></VisitsProvider>);

  expect(await screen.findByText('Visita prevista de demonstração')).toBeTruthy();
  expect(mockGetConsent).not.toHaveBeenCalled();
  expect(mockList).not.toHaveBeenCalled();
});

it('continua consultando consentimento real e filtra estudo sem aceite', async () => {
  const acceptedVisit = { ...visits[0], studyId: 'real-study-accepted', plannedVisitName: 'Visita aceita' };
  const pendingVisit = { ...visits[1], studyId: 'real-study-pending', plannedVisitName: 'Visita pendente' };
  mockList.mockResolvedValue([acceptedVisit, pendingVisit]);
  mockGetConsent.mockImplementation(async (_client, studyId) => ({
    estudo_id: studyId,
    versao: '1.0',
    texto: 'Termo de teste.',
    estado: studyId === 'real-study-accepted' ? 'aceito' : 'pendente',
    aceito_em: studyId === 'real-study-accepted' ? '2026-11-26T12:00:00.000Z' : null,
  }));

  await render(<VisitsProvider><Probe /></VisitsProvider>);

  expect(await screen.findByText('Visita aceita')).toBeTruthy();
  expect(screen.queryByText('Visita pendente')).toBeNull();
  expect(mockGetConsent).toHaveBeenCalledTimes(2);
  expect(mockGetConsent).toHaveBeenCalledWith(mockAuth.client, 'real-study-accepted');
  expect(mockGetConsent).toHaveBeenCalledWith(mockAuth.client, 'real-study-pending');
  expect(screen.getByTestId('blocked-studies').props.children).toBe('1|0');
});

it('mantém o bloqueio e conta falha de consentimento real como não verificada', async () => {
  const realVisit = { ...visits[0], studyId: 'real-study-unverified', plannedVisitName: 'Visita sem consentimento verificado' };
  mockList.mockResolvedValue([realVisit]);
  mockGetConsent.mockRejectedValue(new Error('serviço de consentimento indisponível'));

  await render(<VisitsProvider><Probe /></VisitsProvider>);

  await screen.findByText('success');
  expect(screen.queryByText('Visita sem consentimento verificado')).toBeNull();
  expect(mockGetConsent).toHaveBeenCalledWith(mockAuth.client, 'real-study-unverified');
  expect(screen.getByTestId('blocked-studies').props.children).toBe('0|1');
});

it('com demo desabilitada usa apenas a lista real', async () => {
  mockDemoEnabled = false;
  mockDemoList.mockResolvedValue([{
    ...visits[0],
    id: 'demo-mob-confirmation-001',
    studyId: 'demo-mob-study-001',
    plannedVisitName: 'Visita prevista de demonstração',
  }]);
  mockList.mockResolvedValue([{ ...visits[0], plannedVisitName: 'Visita real' }]);

  await render(<VisitsProvider><Probe /></VisitsProvider>);

  expect(await screen.findByText('Visita real')).toBeTruthy();
  expect(screen.queryByText('Visita prevista de demonstração')).toBeNull();
  expect(mockList).toHaveBeenCalledTimes(1);
  expect(mockDemoList).not.toHaveBeenCalled();
  expect(mockGetConsent).toHaveBeenCalledTimes(1);
});
