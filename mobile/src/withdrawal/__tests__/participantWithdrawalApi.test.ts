import { describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import type { ParticipantStudy } from '../../studies/participantStudiesApi';
import { participantWithdrawalService } from '../participantWithdrawalApi';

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
