import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { studies } from '../../../tests/fixtures/studies';
import type { AuthenticatedHttpClient } from '../../api/http';
import type { ParticipantStudy } from '../../studies/participantStudiesApi';
import type { ParticipantWithdrawalRequest } from '../../withdrawal/participantWithdrawalApi';
import type { ParticipantWithdrawalState } from '../../withdrawal/useParticipantWithdrawal';

jest.mock('expo-secure-store');
jest.setTimeout(30000);
const fetchMock = jest.fn<typeof fetch>();
const mockWithdrawalGet = jest.fn<(client: AuthenticatedHttpClient, participation: ParticipantStudy) => Promise<ParticipantWithdrawalRequest | null>>();
const mockWithdrawalRequest = jest.fn<(client: AuthenticatedHttpClient, participation: ParticipantStudy, reason: string | null) => Promise<ParticipantWithdrawalRequest>>();
let latestWithdrawal: ParticipantWithdrawalRequest | null = null;
Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
const user = { id: 'participant', name: 'Bianca Oliveira', email: 'bianca@example.test', phone: '', role: 'Participante', status: 'Ativo', createdAt: '2026-11-01T00:00:00.000Z' };
const previousUrl = process.env.EXPO_PUBLIC_API_URL;
let studyResponses: (Response | Promise<Response>)[];
function response(status: number, data: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => data } as Response;
}
jest.mock('../../withdrawal/participantWithdrawalApi', () => ({
  ...jest.requireActual<typeof import('../../withdrawal/participantWithdrawalApi')>('../../withdrawal/participantWithdrawalApi'),
  participantWithdrawalService: {
    simulated: true,
    getForParticipation: (client: AuthenticatedHttpClient, participation: ParticipantStudy) => mockWithdrawalGet(client, participation),
    requestWithdrawal: (client: AuthenticatedHttpClient, participation: ParticipantStudy, reason: string | null) => mockWithdrawalRequest(client, participation, reason),
  },
}));
// Records every render of the withdrawal hook: which participation it received and which state it returned.
const mockWithdrawalHookRenders: { participation: ParticipantStudy | undefined; state: ParticipantWithdrawalState }[] = [];
jest.mock('../../withdrawal/useParticipantWithdrawal', () => {
  const actual = jest.requireActual<typeof import('../../withdrawal/useParticipantWithdrawal')>('../../withdrawal/useParticipantWithdrawal');
  return {
    ...actual,
    useParticipantWithdrawal: (...args: Parameters<typeof actual.useParticipantWithdrawal>) => {
      const result = actual.useParticipantWithdrawal(...args);
      mockWithdrawalHookRenders.push({ participation: args[1], state: result.state });
      return result;
    },
  };
});
beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';
  studyResponses = [];
  fetchMock.mockReset().mockImplementation(async url => {
    if (String(url).endsWith('/auth/me')) return response(200, user);
    if (String(url).endsWith('/me/studies')) return studyResponses.shift() ?? response(200, studies);
    if (String(url).includes('/me/consents?estudo_id=')) {
      const studyId = String(url).split('estudo_id=')[1];
      return response(200, { estudo_id: studyId, versao: '1.0', texto: 'Termo de teste.', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z' });
    }
    return response(201);
  });
  latestWithdrawal = null;
  mockWithdrawalHookRenders.length = 0;
  mockWithdrawalGet.mockReset().mockImplementation(async () => latestWithdrawal);
  mockWithdrawalRequest.mockReset().mockRejectedValue(new Error('Unexpected withdrawal request.'));
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue('saved-token');
  jest.mocked(SecureStore.deleteItemAsync).mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = previousUrl;
});
async function openStudies() {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Ver detalhes de Qualidade do sono' });
  return app;
}
async function openDetails() {
  const app = await openStudies();
  await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
  await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1'));
  return app;
}

describe('RF17 — detalhes dos estudos autenticados', () => {
  it('abre os detalhes de E09, mostra somente campos disponíveis e volta sem mudar as abas', async () => {
    const app = await openDetails();
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
    expect(screen.getByText('EST-001')).toBeTruthy();
    expect(screen.getByText('Marina Costa')).toBeTruthy();
    expect(screen.getByText(studies[0].study.objective)).toBeTruthy();
    expect(screen.getByText('01 Abr 2026')).toBeTruthy();
    expect(screen.getByText('28 Nov 2026')).toBeTruthy();
    for (const label of ['ÁREA DE PESQUISA', 'FASE', 'PROTOCOLO', 'CENTRO RESPONSÁVEL']) expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByRole('tab', { name: 'Estudos' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('tab', { name: 'Visitas' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Perfil' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar aos meus estudos' }));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' })).toBeTruthy();
    const queries = fetchMock.mock.calls.filter(([url]) => String(url).includes('/me/studies'));
    expect(queries).toHaveLength(3);
    for (const [url, options] of queries) {
      expect(url).toBe('http://localhost:3000/me/studies');
      expect(options?.headers).toEqual(expect.objectContaining({ Authorization: 'Bearer saved-token' }));
    }
  });

  it('inicia retirada a partir dos detalhes e cancela sem enviar pedido', async () => {
    const app = await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    await screen.findByText('DETALHES DO ESTUDO');
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar retirada voluntária' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1/retirada'));
    expect(screen.getByText('Retirada do estudo')).toBeTruthy();
    expect(screen.getByText('Qualidade do sono')).toBeTruthy();
    expect(screen.getByText('EST-001')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar e voltar ao estudo' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1'));
    expect(screen.getByText('DETALHES DO ESTUDO')).toBeTruthy();
    expect(screen.getByText('Qualidade do sono')).toBeTruthy();
    expect(mockWithdrawalRequest).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
  });

  it('mantém a solicitação selecionada ao voltar e consultar novamente', async () => {
    const app = await openStudies();
    const pending: ParticipantWithdrawalRequest = {
      requestId: 91,
      studyId: 'study-1',
      participationId: 'participation-1',
      requestStatus: 'Pendente',
      requestedAt: '2026-12-03T12:00:00.000Z',
      completedAt: null,
      reason: null,
      participationStatus: 'Ativo',
    };
    mockWithdrawalRequest.mockImplementation(async () => {
      latestWithdrawal = pending;
      return pending;
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    await screen.findByText('DETALHES DO ESTUDO');
    await fireEvent.press(screen.getByRole('button', { name: 'Solicitar retirada voluntária' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1/retirada'));
    await screen.findByRole('button', { name: 'Revisar solicitação' });
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar solicitação' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar solicitação' }));
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    expect(mockWithdrawalRequest).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ participationId: 'participation-1', study: expect.objectContaining({ id: 'study-1' }) }),
      null,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar ao estudo' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1'));
    expect(await screen.findByText('Solicitação de retirada: Pendente')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Acompanhar solicitação' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1/retirada'));
    expect(await screen.findByText('Retirada solicitada')).toBeTruthy();
    expect(mockWithdrawalRequest).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
  });

  it('mostra nos detalhes o pedido RF20 encerrado pela retirada direta RF16 (DV-04)', async () => {
    const withdrawnStudies = studies.map((item, index) => index === 0
      ? { ...item, participationStatus: 'Retirado' as const, withdrawnAt: '2026-12-04' }
      : item);
    const defaultFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => String(url).endsWith('/me/studies')
      ? response(200, withdrawnStudies)
      : defaultFetch(url, init));
    latestWithdrawal = {
      requestId: 91,
      studyId: 'study-1',
      participationId: 'participation-1',
      requestStatus: 'Encerrada por retirada direta',
      requestedAt: '2026-12-03T12:00:00.000Z',
      completedAt: '2026-12-04T15:30:00.000Z',
      reason: null,
      participationStatus: 'Retirado',
    };

    const app = await openDetails();
    expect(await screen.findByText('Solicitação de retirada: Encerrada por retirada direta')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Solicitar retirada voluntária' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Ver situação da retirada' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1/retirada'));
    expect(await screen.findByText('Participação retirada')).toBeTruthy();
    expect(screen.getByText(/registrou a sua retirada antes da decisão do pedido/)).toBeTruthy();
    expect(mockWithdrawalRequest).not.toHaveBeenCalled();
  });

  it('mostra nos detalhes a participação retirada por RF16 com pedido RF20 pendente (I-02)', async () => {
    const withdrawnStudies = studies.map((item, index) => index === 0
      ? { ...item, participationStatus: 'Retirado' as const, withdrawnAt: '2026-12-04' }
      : item);
    const defaultFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => String(url).endsWith('/me/studies')
      ? response(200, withdrawnStudies)
      : defaultFetch(url, init));
    latestWithdrawal = {
      requestId: 91,
      studyId: 'study-1',
      participationId: 'participation-1',
      requestStatus: 'Pendente',
      requestedAt: '2026-12-03T12:00:00.000Z',
      completedAt: null,
      reason: null,
      participationStatus: 'Retirado',
    };

    const app = await openDetails();
    expect(await screen.findByText('Solicitação de retirada: Pendente')).toBeTruthy();
    expect(screen.getAllByText('Participação: Retirado').length).toBeGreaterThan(0);
    expect(screen.queryByText('Participação: Ativo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Solicitar retirada voluntária' })).toBeNull();
    expect(screen.queryByText('O serviço retornou dados inválidos para esta participação.')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Ver situação da retirada' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1/retirada'));
    expect(await screen.findByText('Participação retirada')).toBeTruthy();
    expect(screen.queryByText(/continua ativa/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Revisar solicitação' })).toBeNull();
    expect(mockWithdrawalRequest).not.toHaveBeenCalled();
  });

  it('só consulta a retirada depois do aceite e do toque em “Acessar estudo” (S4-QA-03)', async () => {
    const unavailable = 'A participação selecionada não está disponível nesta sessão.';
    const defaultFetch = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url).includes('/me/consents?estudo_id=')) {
        const studyId = String(url).split('estudo_id=')[1];
        return response(200, { estudo_id: studyId, versao: '1.0', texto: 'Termo de teste.', estado: 'pendente', aceito_em: null });
      }
      if (String(url).endsWith('/me/consents') && init?.method === 'POST') {
        return response(201, { estudo_id: 'study-1', versao: '1.0', estado: 'aceito', aceito_em: '2026-12-11T05:16:00.000Z' });
      }
      return defaultFetch(url, init);
    });
    let releaseWithdrawal!: (value: ParticipantWithdrawalRequest | null) => void;
    mockWithdrawalGet.mockImplementation(() => new Promise(done => { releaseWithdrawal = done; }));

    await openDetails();
    await fireEvent.press(await screen.findByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByRole('button', { name: 'Acessar estudo' })).toBeTruthy();
    expect(screen.queryByText('DETALHES DO ESTUDO')).toBeNull();
    expect(mockWithdrawalGet).not.toHaveBeenCalled();
    expect(mockWithdrawalHookRenders).toHaveLength(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Acessar estudo' }));
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
    expect(screen.getByLabelText('Consultando solicitação de retirada')).toBeTruthy();
    expect(mockWithdrawalGet).toHaveBeenCalledTimes(1);
    expect(mockWithdrawalGet).toHaveBeenCalledWith(expect.anything(),
      expect.objectContaining({ participationId: 'participation-1', study: expect.objectContaining({ id: 'study-1' }) }));

    await act(async () => { releaseWithdrawal(null); });
    expect(await screen.findByRole('button', { name: 'Solicitar retirada voluntária' })).toBeTruthy();
    expect(screen.getByText('Participação: Ativo')).toBeTruthy();
    expect(screen.queryByText(unavailable)).toBeNull();
    expect(mockWithdrawalHookRenders.length).toBeGreaterThan(0);
    expect(mockWithdrawalHookRenders.every(render => render.participation?.study.id === 'study-1')).toBe(true);
    expect(mockWithdrawalHookRenders.map(render => render.state.kind)).not.toContain('error');
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
  });

  it('protege o link de detalhes sem sessão', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    const app = await renderRouter('./src/app', { initialUrl: '/estudos/study-1' });
    await waitFor(() => expect(app.getPathname()).toBe('/login'));
    expect(screen.queryByText('Qualidade do sono')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('protege a rota de retirada direta sem sessão', async () => {
    jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
    const app = await renderRouter('./src/app', { initialUrl: '/estudos/study-1/retirada' });
    await waitFor(() => expect(app.getPathname()).toBe('/login'));
    expect(screen.queryByText('Qualidade do sono')).toBeNull();
    expect(mockWithdrawalGet).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não revela estudo fora das próprias participações', async () => {
    const app = await openStudies();
    await act(async () => { router.push('/estudos/foreign-id'); });
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/foreign-id'));
    expect(await screen.findByText('Estudo não encontrado entre as suas participações.')).toBeTruthy();
    expect(screen.queryByText('EST-001')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Solicitar retirada voluntária' })).toBeNull();
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes('/studies/'))).toBe(true);
  });

  it('não resolve retirada para um estudo fora das participações autenticadas', async () => {
    const app = await openStudies();
    await act(async () => { router.push('/estudos/foreign-id/retirada'); });
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/foreign-id/retirada'));
    expect(await screen.findByText('Estudo não encontrado entre as suas participações.')).toBeTruthy();
    expect(mockWithdrawalGet).not.toHaveBeenCalled();
    expect(mockWithdrawalRequest).not.toHaveBeenCalled();
  });

  it('apresenta carregamento e lista vazia nos detalhes sem conservar o estudo da lista', async () => {
    let resolve!: (value: Response) => void;
    studyResponses.push(response(200, studies), new Promise(done => { resolve = done; }));
    await openDetails();
    expect(screen.getByLabelText('Carregando estudos')).toBeTruthy();
    await act(async () => { resolve(response(200, [])); });
    expect(await screen.findByText('Estudo não encontrado entre as suas participações.')).toBeTruthy();
    expect(screen.queryByText('EST-001')).toBeNull();
  });

  it('repete E09 após erro dos detalhes e recupera os dados', async () => {
    studyResponses.push(response(200, studies), response(503));
    await openDetails();
    expect(await screen.findByText('Não foi possível carregar os dados. Tente novamente.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('EST-001')).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/me/studies'))).toHaveLength(3);
  });

  it('remove os detalhes e retorna ao login quando E09 recebe 401', async () => {
    studyResponses.push(response(200, studies), response(401));
    const app = await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    await waitFor(() => expect(app.getPathname()).toBe('/login'));
    expect(screen.queryByText('Qualidade do sono')).toBeNull();
    expect(screen.queryByText('Marina Costa')).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  });
});
