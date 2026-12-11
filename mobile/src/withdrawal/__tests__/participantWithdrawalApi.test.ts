import { describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import type { ParticipantStudy } from '../../studies/participantStudiesApi';
import { isParticipantWithdrawalRequest, participantWithdrawalService } from '../participantWithdrawalApi';

const participation: ParticipantStudy = {
  participationId: 'participation-real',
  participationStatus: 'Ativo',
  includedAt: '2026-12-01',
  withdrawnAt: null,
  study: {
    id: 'study-real',
    code: 'EST-REAL',
    title: 'Estudo real',
    objective: 'Objetivo real',
    startDate: '2026-12-01',
    endDate: '2027-12-01',
    status: 'execução',
    researcher: 'Pesquisadora',
  },
};

describe('serviço real de retirada', () => {
  it('consulta o estado persistido em /me/studies pela participação autenticada', async () => {
    const request = {
      requestId: 'request-real',
      studyId: 'study-real',
      participationId: 'participation-real',
      requestStatus: 'Pendente',
      requestedAt: '2026-12-02T13:30:00.000Z',
      completedAt: null,
      reason: 'Mudança de disponibilidade',
      participationStatus: 'Ativo',
    };
    const get = jest.fn<AuthenticatedHttpClient['get']>().mockResolvedValue([{
      ...participation,
      withdrawalRequest: request,
    }]);
    const client: AuthenticatedHttpClient = { get, post: async () => ({}) };

    await expect(participantWithdrawalService.getForParticipation(client, participation)).resolves.toEqual(request);
    expect(get).toHaveBeenCalledWith('/me/studies');
  });

  it('envia motivo e identifica a participação real no caminho', async () => {
    const request = {
      requestId: 'request-real',
      studyId: 'study-real',
      participationId: 'participation-real',
      requestStatus: 'Pendente',
      requestedAt: '2026-12-02T13:30:00.000Z',
      completedAt: null,
      reason: 'Mudança de disponibilidade',
      participationStatus: 'Ativo',
    };
    const post = jest.fn<AuthenticatedHttpClient['post']>().mockResolvedValue(request);
    const client: AuthenticatedHttpClient = { get: async () => [], post };

    await expect(participantWithdrawalService.requestWithdrawal(
      client,
      participation,
      '  Mudança de disponibilidade  ',
    )).resolves.toEqual(request);
    expect(post).toHaveBeenCalledWith(
      '/me/participations/participation-real/withdrawal-requests',
      { reason: 'Mudança de disponibilidade' },
    );
  });

  it('não envia pedido sem participação ativa', async () => {
    const post = jest.fn<AuthenticatedHttpClient['post']>();
    const client: AuthenticatedHttpClient = { get: async () => [], post };

    await expect(participantWithdrawalService.requestWithdrawal(
      client,
      { ...participation, participationStatus: 'Retirado' },
      null,
    )).rejects.toThrow('não está ativa');
    expect(post).not.toHaveBeenCalled();
  });
});

// Combinações de pedido RF20 e participação (contrato RF19–RF22, seção de estado incompatível).
const basePending = {
  requestId: 'request-real',
  studyId: 'study-real',
  participationId: 'participation-real',
  requestStatus: 'Pendente',
  requestedAt: '2026-12-02T13:30:00.000Z',
  completedAt: null,
  reason: null,
  participationStatus: 'Ativo',
};
const baseCompleted = {
  ...basePending,
  requestStatus: 'Efetivada',
  completedAt: '2026-12-03T13:30:00.000Z',
  participationStatus: 'Retirado',
};
// I-02: retirada direta RF16 registrada enquanto o pedido RF20 aguardava decisão.
const pendingAfterDirectWithdrawal = { ...basePending, participationStatus: 'Retirado' };
// DV-04: a API encerra o pedido pendente quando a retirada direta RF16 é registrada.
const closedByDirectWithdrawal = {
  ...basePending,
  requestStatus: 'Encerrada por retirada direta',
  completedAt: '2026-12-04T15:30:00.000Z',
  participationStatus: 'Retirado',
};

describe('validação do pedido de retirada', () => {
  it.each([
    ['participação ativa com pedido pendente', basePending],
    ['participação retirada com pedido efetivado', baseCompleted],
    ['participação retirada por RF16 com pedido ainda pendente (I-02)', pendingAfterDirectWithdrawal],
    ['pedido encerrado por retirada direta (DV-04)', closedByDirectWithdrawal],
  ])('aceita %s', (_, value) => {
    expect(isParticipantWithdrawalRequest(value)).toBe(true);
  });

  it.each([
    ['efetivado com participação ativa', { ...baseCompleted, participationStatus: 'Ativo' }],
    ['encerrado por RF16 com participação ativa', { ...closedByDirectWithdrawal, participationStatus: 'Ativo' }],
    ['encerrado por RF16 sem data de encerramento', { ...closedByDirectWithdrawal, completedAt: null }],
    ['efetivado sem data de efetivação', { ...baseCompleted, completedAt: null }],
    ['pendente com data de efetivação', { ...basePending, completedAt: '2026-12-03T13:30:00.000Z' }],
    ['pendente após RF16 com data de efetivação', { ...pendingAfterDirectWithdrawal, completedAt: '2026-12-03T13:30:00.000Z' }],
    ['situação de participação desconhecida', { ...basePending, participationStatus: 'Concluído' }],
    ['situação de participação ausente', { ...basePending, participationStatus: undefined }],
    ['estado de pedido desconhecido', { ...basePending, requestStatus: 'Cancelada' }],
    ['identificador ausente', { ...basePending, requestId: '' }],
    ['data de solicitação inválida', { ...basePending, requestedAt: 'ontem' }],
    ['motivo com tipo inválido', { ...basePending, reason: 42 }],
    ['valor que não é objeto', 'Pendente'],
  ])('rejeita %s', (_, value) => {
    expect(isParticipantWithdrawalRequest(value)).toBe(false);
  });
});

describe('serviço real de retirada · estados da participação', () => {
  function clientWith(withdrawalRequest: unknown, participationStatus: 'Ativo' | 'Retirado' = 'Ativo') {
    const get = jest.fn<AuthenticatedHttpClient['get']>().mockResolvedValue([{
      ...participation,
      participationStatus,
      withdrawalRequest,
    }]);
    return { get, post: async () => ({}) } satisfies AuthenticatedHttpClient;
  }

  it('devolve null para participação ativa sem pedido', async () => {
    await expect(participantWithdrawalService.getForParticipation(clientWith(null), participation)).resolves.toBeNull();
  });

  it('devolve null para participação retirada sem pedido', async () => {
    const withdrawn = { ...participation, participationStatus: 'Retirado' as const };
    await expect(participantWithdrawalService.getForParticipation(clientWith(null, 'Retirado'), withdrawn)).resolves.toBeNull();
  });

  it('preserva o pedido pendente recebido após a retirada direta RF16 (I-02)', async () => {
    const withdrawn = { ...participation, participationStatus: 'Retirado' as const };
    await expect(participantWithdrawalService.getForParticipation(
      clientWith(pendingAfterDirectWithdrawal, 'Retirado'),
      withdrawn,
    )).resolves.toEqual(pendingAfterDirectWithdrawal);
  });

  it('preserva o pedido encerrado por retirada direta (DV-04)', async () => {
    const withdrawn = { ...participation, participationStatus: 'Retirado' as const };
    await expect(participantWithdrawalService.getForParticipation(
      clientWith(closedByDirectWithdrawal, 'Retirado'),
      withdrawn,
    )).resolves.toEqual(closedByDirectWithdrawal);
  });

  it('continua rejeitando pedido estruturalmente inválido', async () => {
    await expect(participantWithdrawalService.getForParticipation(
      clientWith({ ...pendingAfterDirectWithdrawal, requestedAt: null }, 'Retirado'),
      { ...participation, participationStatus: 'Retirado' },
    )).rejects.toThrow('O serviço retornou dados inválidos para esta participação.');
  });

  it('recusa como resposta de criação um pedido cuja participação já está retirada', async () => {
    const post = jest.fn<AuthenticatedHttpClient['post']>().mockResolvedValue(pendingAfterDirectWithdrawal);
    const client: AuthenticatedHttpClient = { get: async () => [], post };

    await expect(participantWithdrawalService.requestWithdrawal(client, participation, null))
      .rejects.toThrow('O serviço retornou uma resposta inválida para a solicitação.');
  });
});
