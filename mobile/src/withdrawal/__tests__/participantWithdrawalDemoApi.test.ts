import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import type { ParticipantStudy } from '../../studies/participantStudiesApi';
import {
  DEMO_PARTICIPATION_ID,
  DEMO_STUDY_ID,
  isParticipantStudyDemoEnabled,
} from '../../demo/participantStudyDemoApi';
import {
  participantWithdrawalDemoService,
  resetParticipantWithdrawalDemo,
  setDemoWithdrawalFailureOnce,
} from '../../demo/participantWithdrawalDemoApi';
import {
  isParticipantWithdrawalRequest,
  participantWithdrawalService,
} from '../participantWithdrawalApi';

const previousMode = process.env.EXPO_PUBLIC_DEMO_STUDY;
const client: AuthenticatedHttpClient = {
  get: jest.fn(async () => null),
  post: jest.fn(async () => ({})),
};
const participation: ParticipantStudy = {
  participationId: DEMO_PARTICIPATION_ID,
  participationStatus: 'Ativo',
  includedAt: '2026-12-01',
  withdrawnAt: null,
  study: {
    id: DEMO_STUDY_ID,
    code: 'DEMO-MOB-001',
    title: 'Estudo Demonstrativo de Teste Mobile',
    objective: 'Dados fictícios para demonstração.',
    startDate: '2026-12-01',
    endDate: '2027-12-01',
    status: 'recrutamento',
    researcher: 'Equipe acadêmica',
  },
};

beforeEach(() => {
  process.env.EXPO_PUBLIC_DEMO_STUDY = '1';
  resetParticipantWithdrawalDemo();
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  if (previousMode === undefined) delete process.env.EXPO_PUBLIC_DEMO_STUDY;
  else process.env.EXPO_PUBLIC_DEMO_STUDY = previousMode;
  resetParticipantWithdrawalDemo();
});

async function request(reason: string | null = null) {
  const pending = participantWithdrawalDemoService.requestWithdrawal(client, participation, reason);
  const result = pending.then(
    value => ({ value }),
    error => ({ error }),
  );
  await jest.runAllTimersAsync();
  const resolved = await result;
  if ('error' in resolved) throw resolved.error;
  return resolved.value;
}

describe('adaptador local de retirada voluntária', () => {
  it('exige o modo de demonstração explicitamente habilitado em desenvolvimento', () => {
    expect(isParticipantStudyDemoEnabled()).toBe(__DEV__);
    process.env.EXPO_PUBLIC_DEMO_STUDY = '0';
    expect(participantWithdrawalService.simulated).toBe(false);
  });

  it('só atende a participação demonstrativa fornecida pelo serviço de estudos', async () => {
    await expect(participantWithdrawalDemoService.getForParticipation(client, {
      ...participation,
      participationId: 'participation-alheia',
    })).rejects.toThrow('somente para a participação demonstrativa');
    await expect(participantWithdrawalDemoService.getForParticipation(client, {
      ...participation,
      study: { ...participation.study, id: 'outro-estudo' },
    })).rejects.toThrow('somente para a participação demonstrativa');
  });

  it('cria pedido pendente sem alterar a participação nem chamar a API', async () => {
    const response = await request('Mudança de disponibilidade');
    expect(response).toEqual(expect.objectContaining({
      studyId: DEMO_STUDY_ID,
      participationId: DEMO_PARTICIPATION_ID,
      requestStatus: 'Pendente',
      completedAt: null,
      reason: 'Mudança de disponibilidade',
      participationStatus: 'Ativo',
    }));
    expect(isParticipantWithdrawalRequest(response)).toBe(true);
    await expect(participantWithdrawalDemoService.getForParticipation(client, participation)).resolves.toEqual(response);
    expect(client.get).not.toHaveBeenCalled();
    expect(client.post).not.toHaveBeenCalled();
  });

  it('trata reenvio idêntico como a mesma solicitação e conflito com motivo diferente', async () => {
    const first = await request('Motivo opcional.');
    await expect(request('Motivo opcional.')).resolves.toEqual(first);
    await expect(request('Outro motivo.')).rejects.toThrow('Já existe uma solicitação de retirada pendente');
  });

  it('evita criar dois pedidos para duas submissões simultâneas idênticas', async () => {
    const first = participantWithdrawalDemoService.requestWithdrawal(client, participation, null);
    const second = participantWithdrawalDemoService.requestWithdrawal(client, participation, null);
    await jest.runAllTimersAsync();
    await expect(first).resolves.toEqual(await second);
  });

  it('não conserva uma falha e permite repetir o envio', async () => {
    setDemoWithdrawalFailureOnce();
    const failed = participantWithdrawalDemoService.requestWithdrawal(client, participation, null);
    const failure = expect(failed).rejects.toThrow('Não foi possível enviar');
    await jest.runAllTimersAsync();
    await failure;
    await expect(participantWithdrawalDemoService.getForParticipation(client, participation)).resolves.toBeNull();
    await expect(request()).resolves.toEqual(expect.objectContaining({ requestStatus: 'Pendente' }));
  });

  it('mantém o pedido isolado por sessão autenticada', async () => {
    await request();
    const otherClient: AuthenticatedHttpClient = { get: async () => null, post: async () => ({}) };
    await expect(participantWithdrawalDemoService.getForParticipation(otherClient, participation)).resolves.toBeNull();
  });
});
