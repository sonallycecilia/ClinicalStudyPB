import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as SecureStore from 'expo-secure-store';
import { participantStudyConsentService, type ParticipantStudyConsent } from '../../consent/participantStudyConsentApi';
import { studies } from '../../../tests/fixtures/studies';

jest.mock('expo-secure-store');
jest.mock('../../consent/participantStudyConsentApi', () => ({
  ...jest.requireActual<typeof import('../../consent/participantStudyConsentApi')>('../../consent/participantStudyConsentApi'),
  participantStudyConsentService: {
    getForStudy: jest.fn(),
    registerAcceptance: jest.fn(),
  },
}));
jest.setTimeout(30000);

const getConsent = jest.mocked(participantStudyConsentService.getForStudy);
const registerConsent = jest.mocked(participantStudyConsentService.registerAcceptance);
const fetchMock = jest.fn<typeof fetch>();
Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
const user = { id: 'participant', name: 'Bianca Oliveira', email: 'bianca@example.test', phone: '', role: 'Participante', status: 'Ativo', createdAt: '2026-11-01T00:00:00.000Z' };
const previousUrl = process.env.EXPO_PUBLIC_API_URL;
const termText = [
  '1. Informações sobre a participação\nTexto simulado do estudo.',
  '2. Participação voluntária\nA participação é voluntária.',
  '3. Compromissos do participante\nAcompanhar as atividades simuladas.',
  '4. Riscos, benefícios e confidencialidade\nO sistema utiliza dados fictícios.',
  '5. Declaração de consentimento\nConfirmo a leitura desta versão.',
].join('\n\n');

function consent(studyId = studies[0].study.id, status: 'pendente' | 'aceito' = 'pendente', version = '1.0'): ParticipantStudyConsent {
  return {
    estudo_id: studyId, versao: version, texto: termText, estado: status,
    aceito_em: status === 'aceito' ? '2026-11-26T12:00:00.000Z' : null,
  };
}
function response(status: number, data: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => data } as Response;
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';
  fetchMock.mockReset().mockImplementation(async url => {
    if (String(url).endsWith('/auth/me')) return response(200, user);
    if (String(url).endsWith('/me/studies')) return response(200, studies);
    return response(201);
  });
  getConsent.mockReset().mockImplementation(async (_client, studyId) => consent(studyId));
  registerConsent.mockReset().mockImplementation(async (_client, studyId, version) => ({
    estudo_id: studyId, versao: version, estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z',
  }));
  jest.mocked(SecureStore.getItemAsync).mockReset().mockResolvedValue('saved-token');
  jest.mocked(SecureStore.setItemAsync).mockReset().mockResolvedValue(undefined);
  jest.mocked(SecureStore.deleteItemAsync).mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = previousUrl;
});

async function openStudies() {
  const app = await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Ver detalhes de Qualidade do sono' });
  await screen.findAllByText(/Aceite (pendente|confirmado|não verificado)/);
  return app;
}

async function openStudyTerm() {
  const app = await openStudies();
  await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
  await screen.findByText('TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO');
  return app;
}

describe('S3C-MOB-01 — aceite específico por estudo', () => {
  it('entra na lista sem termo geral e consulta o estado individual do estudo', async () => {
    const app = await openStudies();
    expect(app.getPathname()).toBe('/');
    expect(screen.queryByText('PRIMEIRO ACESSO')).toBeNull();
    expect(screen.getByText('Aceite pendente')).toBeTruthy();
    await waitFor(() => expect(getConsent).toHaveBeenCalledWith(expect.anything(), studies[0].study.id));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/me/consents'))).toBe(false);
  });

  it('apresenta o termo completo da versão consultada e bloqueia os detalhes enquanto pendente', async () => {
    await openStudyTerm();
    for (const section of [
      '1. Informações sobre a participação', '2. Participação voluntária',
      '3. Compromissos do participante', '4. Riscos, benefícios e confidencialidade',
      '5. Declaração de consentimento',
    ]) expect(screen.getByText(section)).toBeTruthy();
    expect(screen.getByText('Qualidade do sono')).toBeTruthy();
    expect(screen.getByText('Código do estudo: EST-001')).toBeTruthy();
    expect(screen.getByText('Versão 1.0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Li e aceito' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeTruthy();
    expect(screen.queryByText('DETALHES DO ESTUDO')).toBeNull();
  });

  it('Agora não retorna à lista sem registrar aceite e uma nova consulta mantém o estudo pendente', async () => {
    const app = await openStudyTerm();
    await fireEvent.press(screen.getByRole('button', { name: 'Agora não' }));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(screen.getByText('Aceite pendente')).toBeTruthy();
    expect(registerConsent).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    expect(await screen.findByText('TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO')).toBeTruthy();
    expect(getConsent.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('aceite confirmado pelo servidor libera o estudo somente após a ação de acesso', async () => {
    const app = await openStudyTerm();
    await fireEvent.press(screen.getByRole('button', { name: 'Li e aceito' }));
    expect((await screen.findAllByText('Aceite confirmado')).length).toBeGreaterThan(0);
    expect(registerConsent).toHaveBeenCalledTimes(1);
    expect(registerConsent).toHaveBeenCalledWith(expect.anything(), studies[0].study.id, '1.0');
    expect(screen.queryByText('DETALHES DO ESTUDO')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Acessar estudo' }));
    await waitFor(() => expect(app.getPathname()).toBe('/estudos/study-1'));
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
  });

  it('identifica a confirmação local como simulação, não como resposta do servidor', async () => {
    const previousDemoMode = process.env.EXPO_PUBLIC_DEMO_STUDY;
    try {
      await openStudyTerm();
      process.env.EXPO_PUBLIC_DEMO_STUDY = '1';
      await fireEvent.press(screen.getByRole('button', { name: 'Li e aceito' }));
      expect(await screen.findByText('DEMONSTRAÇÃO LOCAL — esta confirmação não é enviada nem salva no servidor.')).toBeTruthy();
      expect(await screen.findByText('Aceite simulado nesta sessão')).toBeTruthy();
      expect((await screen.findAllByText('Aceite simulado (local)')).length).toBeGreaterThan(0);
    } finally {
      if (previousDemoMode === undefined) delete process.env.EXPO_PUBLIC_DEMO_STUDY;
      else process.env.EXPO_PUBLIC_DEMO_STUDY = previousDemoMode;
    }
  });

  it('abre diretamente o estudo cuja versão vigente já está aceita no servidor', async () => {
    getConsent.mockResolvedValue(consent(studies[0].study.id, 'aceito'));
    await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
    expect(screen.queryByText('TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO')).toBeNull();
    expect(registerConsent).not.toHaveBeenCalled();
  });

  it('mantém estados independentes e exige a versão vigente do estudo selecionado', async () => {
    const second = {
      ...studies[0], participationId: 'participation-2',
      study: { ...studies[0].study, id: 'study-2', code: 'EST-002', title: 'Atividade física' },
    };
    fetchMock.mockImplementation(async url => {
      if (String(url).endsWith('/auth/me')) return response(200, user);
      if (String(url).endsWith('/me/studies')) return response(200, [studies[0], second]);
      return response(201);
    });
    getConsent.mockImplementation(async (_client, studyId) => studyId === studies[0].study.id
      ? consent(studyId, 'aceito', '1.0') : consent(studyId, 'pendente', '2.0'));
    const app = await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar aos meus estudos' }));
    await screen.findByRole('button', { name: 'Ver detalhes de Atividade física' });
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Atividade física' }));
    expect(await screen.findByText('TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO')).toBeTruthy();
    expect(screen.getByText('Versão 2.0')).toBeTruthy();
    expect(app.getPathname()).toBe('/estudos/study-2');
  });

  it('falha na consulta mantém o estudo bloqueado e oferece nova tentativa', async () => {
    getConsent.mockResolvedValueOnce(consent());
    getConsent.mockRejectedValueOnce(new Error('offline'));
    const app = await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    expect(await screen.findByText('Não foi possível verificar seu aceite.')).toBeTruthy();
    expect(screen.queryByText('DETALHES DO ESTUDO')).toBeNull();
    getConsent.mockResolvedValue(consent());
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO')).toBeTruthy();
    expect(app.getPathname()).toBe('/estudos/study-1');
  });

  it('falha no envio consulta o servidor e não confirma enquanto o aceite continuar pendente', async () => {
    registerConsent.mockRejectedValueOnce(new Error('offline'));
    const app = await openStudyTerm();
    await fireEvent.press(screen.getByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByText('Não foi possível verificar seu aceite.')).toBeTruthy();
    expect(screen.queryByText('Aceite confirmado')).toBeNull();
    expect(screen.queryByText('DETALHES DO ESTUDO')).toBeNull();
    expect(getConsent).toHaveBeenCalledTimes(3);
    getConsent.mockResolvedValue(consent());
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('button', { name: 'Li e aceito' })).toBeEnabled();
    expect(app.getPathname()).toBe('/estudos/study-1');
  });

  it('recupera o aceite quando a resposta do envio se perde, após confirmar o estado no servidor', async () => {
    registerConsent.mockRejectedValueOnce(new Error('response lost'));
    getConsent
      .mockResolvedValueOnce(consent())
      .mockResolvedValueOnce(consent())
      .mockResolvedValueOnce(consent(studies[0].study.id, 'aceito'));
    await openStudyTerm();
    await fireEvent.press(screen.getByRole('button', { name: 'Li e aceito' }));
    expect((await screen.findAllByText('Aceite confirmado')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Não foi possível verificar seu aceite.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).toBeNull();
    expect(registerConsent).toHaveBeenCalledTimes(1);
  });

  it('recupera aceite persistido após reabrir a aplicação sem estado local definitivo', async () => {
    const first = await openStudyTerm();
    await fireEvent.press(screen.getByRole('button', { name: 'Li e aceito' }));
    await screen.findAllByText('Aceite confirmado');
    await first.unmount();
    getConsent.mockResolvedValue(consent(studies[0].study.id, 'aceito'));
    await openStudies();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver detalhes de Qualidade do sono' }));
    expect(await screen.findByText('DETALHES DO ESTUDO')).toBeTruthy();
    expect(registerConsent).toHaveBeenCalledTimes(1);
  });

  it('ignora toques repetidos enquanto o registro está em andamento', async () => {
    let resolve!: (value: { estudo_id: string; versao: string; estado: 'aceito'; aceito_em: string }) => void;
    registerConsent.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    await openStudyTerm();
    const button = screen.getByRole('button', { name: 'Li e aceito' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(registerConsent).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Registrando aceite…')).toBeTruthy();
    await act(async () => resolve({
      estudo_id: studies[0].study.id, versao: '1.0', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z',
    }));
    expect((await screen.findAllByText('Aceite confirmado')).length).toBeGreaterThan(0);
  });
});
