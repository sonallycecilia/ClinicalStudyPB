import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { participantVisitsService, type Visit, type VisitConfirmationResponse, visitsForScope } from '../../visits/participantVisitsApi';
import { HttpError } from '../../api/http';
import { visits } from '../../../tests/fixtures/visits';

const mockCreateReschedule = jest.fn<(input: {
  scheduledVisitId: string;
  reason: string;
  suggestedDate: string;
}) => Promise<unknown>>();

jest.mock('../../visits/participantVisitsApi', () => ({
  ...jest.requireActual<typeof import('../../visits/participantVisitsApi')>('../../visits/participantVisitsApi'),
  participantVisitsService: { listForAuthenticatedParticipant: jest.fn(), confirmAttendance: jest.fn() },
}));
jest.mock('../../visits/participantRescheduleApi', () => ({
  ...jest.requireActual<typeof import('../../visits/participantRescheduleApi')>('../../visits/participantRescheduleApi'),
  createParticipantRescheduleService: () => ({
    simulated: false,
    createRequest: (input: { scheduledVisitId: string; reason: string; suggestedDate: string }) => mockCreateReschedule(input),
  }),
}));
jest.mock('../../consent/participantStudyConsentApi', () => ({
  ...jest.requireActual<typeof import('../../consent/participantStudyConsentApi')>('../../consent/participantStudyConsentApi'),
  participantStudyConsentService: {
    getForStudy: jest.fn(async (_client, studyId) => ({
      estudo_id: studyId, versao: '1.0', texto: 'Termo de teste.', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z',
    })),
    registerAcceptance: jest.fn(),
  },
}));
const listMock = jest.mocked(participantVisitsService.listForAuthenticatedParticipant);
const confirmMock = jest.mocked(participantVisitsService.confirmAttendance);

jest.mock('expo-secure-store');
jest.setTimeout(30000);
const fetchMock = jest.fn<typeof fetch>();
Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
const user = { id: 'participant', name: 'Bianca Oliveira', email: 'bianca.oliveira@clinicalstudypb.test', phone: '', role: 'Participante', status: 'Ativo', createdAt: '2026-11-01T00:00:00.000Z' };
const previousUrl = process.env.EXPO_PUBLIC_API_URL;
beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-22T12:00:00Z'));
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';
  fetchMock.mockReset();
  listMock.mockReset().mockRejectedValue(new HttpError(404));
  confirmMock.mockReset();
  mockCreateReschedule.mockReset().mockRejectedValue(new Error('Falha simulada no serviço.'));
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue(null);
});
afterEach(() => {
  jest.restoreAllMocks();
  if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = previousUrl;
});


async function openVisits() {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('saved-token');
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => user } as Response);
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(app.getPathname()).toBe('/'));
  await fireEvent.press(screen.getByRole('tab', { name: 'Visitas' }));
  await waitFor(() => expect(app.getPathname()).toBe('/visitas'));
  return app;
}

async function openRescheduleForm() {
  listMock.mockImplementation(async scope => visitsForScope(visits, scope));
  const app = await openVisits();
  await fireEvent.press(await screen.findByRole('button', { name: 'Ver detalhes de Visita A' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Solicitar reagendamento' }));
  await waitFor(() => expect(app.getPathname()).toBe('/visitas/1/reagendar'));
  return app;
}

async function fillRescheduleForm() {
  await fireEvent.press(screen.getByRole('button', { name: /Preferência de nova data/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Próximo mês' }));
  const nextMonth = new Date();
  nextMonth.setDate(1);
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const suggestedDate = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-${String(nextMonth.getDate()).padStart(2, '0')}`;
  await fireEvent.press(screen.getByRole('button', { name: `Selecionar ${nextMonth.toLocaleDateString('pt-BR')}` }));
  await fireEvent.changeText(screen.getByLabelText('Motivo'), 'Motivo de teste.');
  return suggestedDate;
}

describe('Visitas — navegação autenticada', () => {
  it('protege links diretos de lista, detalhes, ações e perfil sem sessão', async () => {
    for (const path of ['/visitas', '/visitas/1', '/visitas/1/reagendar', '/perfil']) {
      const app = await renderRouter('./src/app', { initialUrl: path });
      await waitFor(() => expect(app.getPathname()).toBe('/login'));
      expect(screen.queryByText('Visita A')).toBeNull();
      await app.unmount();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mostra indisponibilidade sem dados fictícios para o participante autenticado', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue('saved-token');
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => user } as Response);
    const app = await renderRouter('./src/app', { initialUrl: '/visitas' });
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Visitas' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas'));
    expect(await screen.findByText(/O recurso solicitado não foi encontrado/)).toBeTruthy();
    expect(screen.queryByText('Visita A')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('navega por detalhes, confirma presença, solicita reagendamento pendente e preserva a visita original', async () => {
    listMock.mockImplementation(async scope => visitsForScope(visits, scope));
    confirmMock.mockResolvedValue({
      scheduledVisitId: 1,
      scheduledDate: '2026-11-29',
      status: 'Agendada',
      attendanceConfirmed: true,
      confirmedAt: '2026-11-22T12:30:00.000Z',
    });
    const app = await openVisits();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ver detalhes de Visita A' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1'));
    expect(screen.getByText('Código TEST-1')).toBeTruthy();
    expect(screen.getByText('INSTRUÇÕES DE PREPARO')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1/confirmar'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));
    expect(await screen.findByText('Presença confirmada')).toBeTruthy();
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Confirmar presença' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar aos detalhes' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar reagendamento' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1/reagendar'));
    expect(screen.getByText(/A visita atual permanece válida/)).toBeTruthy();
    expect(screen.getByText('Informe o motivo do pedido.')).toBeTruthy();
    expect(screen.getByText('Selecione uma nova data.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enviar solicitação' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: /Preferência de nova data/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Próximo mês' }));
    const nextMonth = new Date();
    nextMonth.setDate(1);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const suggestedDate = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-${String(nextMonth.getDate()).padStart(2, '0')}`;
    await fireEvent.press(screen.getByRole('button', { name: `Selecionar ${nextMonth.toLocaleDateString('pt-BR')}` }));
    await fireEvent.changeText(screen.getByLabelText('Motivo'), '  Preferência de horário para transporte.  ');
    let resolveReschedule!: (response: unknown) => void;
    mockCreateReschedule.mockReturnValue(new Promise(resolve => { resolveReschedule = resolve; }));
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
      fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
    });
    expect(screen.getByText('Enviando solicitação...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enviando...' }).props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(mockCreateReschedule).toHaveBeenCalledTimes(1);
    await act(async () => { resolveReschedule({
      requestId: 81,
      scheduledVisitId: '1',
      requestStatus: 'Pendente',
      scheduledDate: '2026-11-29',
      suggestedDate,
    }); });
    expect(await screen.findByText('Solicitação enviada.')).toBeTruthy();
    expect(mockCreateReschedule).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Protocolo: 81')).toBeTruthy();
    expect(screen.getByText(`Data sugerida: ${suggestedDate.split('-').reverse().join('/')}`)).toBeTruthy();
    expect(mockCreateReschedule).toHaveBeenCalledWith({
      scheduledVisitId: '1',
      reason: 'Preferência de horário para transporte.',
      suggestedDate,
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar aos detalhes' }));
    expect(screen.getByText('Agendada')).toBeTruthy();
    expect(screen.getByText('Presença confirmada')).toBeTruthy();
    expect(screen.getByText('Data vigente: 29/11/2026')).toBeTruthy();
    expect(screen.getByText(`Data sugerida: ${suggestedDate.split('-').reverse().join('/')}`)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Solicitar reagendamento' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar para visitas' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Ausente')).toBeTruthy();
    expect(screen.getByText('Cancelada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Visita D' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/4'));
    expect(screen.queryByRole('button', { name: 'Confirmar presença' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Solicitar reagendamento' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar para visitas' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas'));
    expect(screen.getByRole('tab', { name: 'Histórico' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('button', { name: 'Ver detalhes de Visita D' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/auth/me");
  });

  it('não envia reagendamento inválido e mantém a data vigente da visita', async () => {
    await openRescheduleForm();
    await fireEvent.changeText(screen.getByLabelText('Motivo'), 'Motivo preenchido sem data.');
    const submit = screen.getByRole('button', { name: 'Enviar solicitação' });
    expect(submit.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(submit);
    expect(mockCreateReschedule).not.toHaveBeenCalled();
    expect(screen.getByText('Selecione uma nova data.')).toBeTruthy();
    expect(screen.getByText(/29 Nov 2026/)).toBeTruthy();
  });

  it('mantém os campos após conflito e permite tentar novamente', async () => {
    await openRescheduleForm();
    const suggestedDate = await fillRescheduleForm();
    mockCreateReschedule
      .mockRejectedValueOnce(Object.assign(new Error('Já existe um pedido pendente.'), { status: 409 }))
      .mockResolvedValueOnce({
        requestId: 82,
        scheduledVisitId: '1',
        requestStatus: 'Pendente',
        scheduledDate: '2026-11-29',
        suggestedDate,
      });

    await fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
    expect(await screen.findByText('Já existe um pedido pendente.')).toBeTruthy();
    expect(screen.getByLabelText('Motivo').props.value).toBe('Motivo de teste.');

    await fireEvent.changeText(screen.getByLabelText('Motivo'), 'Motivo atualizado.');
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
    expect(await screen.findByText('Solicitação enviada.')).toBeTruthy();
    expect(mockCreateReschedule).toHaveBeenCalledTimes(2);
  });

  it('não apresenta resposta inválida como sucesso e permite corrigir uma tentativa', async () => {
    await openRescheduleForm();
    const suggestedDate = await fillRescheduleForm();
    mockCreateReschedule
      .mockResolvedValueOnce({
        requestId: 83,
        scheduledVisitId: 'outra-visita',
        requestStatus: 'Pendente',
        scheduledDate: '2026-11-29',
        suggestedDate,
      })
      .mockResolvedValueOnce({
        requestId: 84,
        scheduledVisitId: '1',
        requestStatus: 'Pendente',
        scheduledDate: '2026-11-29',
        suggestedDate,
      });

    await fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
    expect(await screen.findByText('O serviço retornou dados inválidos para o pedido. Tente novamente.')).toBeTruthy();
    expect(screen.queryByText(/Pedido de reagendamento pendente/)).toBeNull();
    expect(screen.getByLabelText('Motivo').props.value).toBe('Motivo de teste.');

    await fireEvent.press(screen.getByRole('button', { name: 'Enviar solicitação' }));
    expect(await screen.findByText('Solicitação enviada.')).toBeTruthy();
  });

  it('sair do formulário antes do envio não cria pedido', async () => {
    const app = await openRescheduleForm();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar aos detalhes' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1'));
    expect(mockCreateReschedule).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Solicitar reagendamento' })).toBeTruthy();
  });

  it('falha sem confirmar, permite retry e protege duplo toque', async () => {
    listMock.mockImplementation(async scope => visitsForScope(visits, scope));
    let resolve!: (value: VisitConfirmationResponse) => void;
    confirmMock
      .mockRejectedValueOnce(new Error('falha'))
      .mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const app = await openVisits();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ver detalhes de Visita A' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));
    await waitFor(() => expect(app.getPathname()).toBe('/visitas/1/confirmar'));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar presença' }));
    expect(await screen.findByText('Não foi possível confirmar sua presença. Tente novamente.')).toBeTruthy();
    expect(screen.queryByText('Presença confirmada')).toBeNull();
    await act(async () => {
      const retry = screen.getByRole('button', { name: 'Confirmar presença' });
      fireEvent.press(retry);
      fireEvent.press(retry);
    });
    expect(confirmMock).toHaveBeenCalledTimes(2);
    await act(async () => { resolve({
      scheduledVisitId: 1,
      scheduledDate: '2026-11-29',
      status: 'Agendada',
      attendanceConfirmed: true,
      confirmedAt: '2026-11-22T12:30:00.000Z',
    }); });
    expect(await screen.findByText('Presença confirmada')).toBeTruthy();
  });

  it('recupera indicação confirmada em nova listagem e não mostra em visitas realizadas', async () => {
    listMock.mockImplementation(async scope => visitsForScope(
      scope === 'upcoming'
        ? [{ ...visits[0], attendanceConfirmed: true, confirmedAt: '2026-11-22T12:30:00.000Z' }]
        : [{ ...visits[2], attendanceConfirmed: true, confirmedAt: '2026-11-22T12:30:00.000Z' }],
      scope,
    ));
    await openVisits();
    expect(await screen.findByText('Presença confirmada')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Visita C')).toBeTruthy();
    expect(screen.queryByText('Presença confirmada')).toBeNull();
  });

  it('mostra os dois escopos vazios, permite repetir erros e recupera sem dados locais', async () => {
    let resolve!: (value: Visit[]) => void;
    listMock.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    await openVisits();
    expect(screen.getByLabelText('Carregando visitas')).toBeTruthy();
    await act(async () => { resolve([]); });
    expect(await screen.findByText('Você não tem próximas visitas agendadas.')).toBeTruthy();
    listMock.mockResolvedValueOnce([]);
    await fireEvent.press(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Seu histórico de comparecimento ainda está vazio.')).toBeTruthy();
    listMock.mockRejectedValueOnce(new Error('Falha no serviço.'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Próximas visitas' }));
    expect(await screen.findByText('Falha no serviço.')).toBeTruthy();
    listMock.mockResolvedValueOnce(visitsForScope(visits, 'upcoming'));
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Visita A')).toBeTruthy();
  });

  it('trata uma visita inexistente sem mostrar dados de outra visita', async () => {
    listMock.mockResolvedValue(visitsForScope(visits, 'upcoming'));
    await openVisits();
    await act(async () => { router.push('/visitas/inexistente'); });
    expect(await screen.findByText('Visita não encontrada nesta agenda.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar presença' })).toBeNull();
  });

  it('preserva detalhes quando E10 não fornece código, local ou instruções de preparo', async () => {
    listMock.mockResolvedValue([{ ...visits[0], code: undefined, location: undefined, preparation: undefined }]);
    await openVisits();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ver detalhes de Visita A' }));
    expect(await screen.findByText('Visita 01')).toBeTruthy();
    expect(screen.getByText('Local a informar')).toBeTruthy();
    expect(screen.queryByText('Código TEST-1')).toBeNull();
    expect(screen.queryByText('INSTRUÇÕES DE PREPARO')).toBeNull();
    expect(screen.queryByText(/Chegue com 15 minutos/)).toBeNull();
  });
});
