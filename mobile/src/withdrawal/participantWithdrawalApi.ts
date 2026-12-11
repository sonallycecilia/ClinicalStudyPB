import type { AuthenticatedHttpClient } from '../api/http';
import type { ParticipantStudy } from '../studies/participantStudiesApi';
import { isRecord } from '../api/validation';

/** Encerrada por retirada direta: a equipe registrou a retirada (RF16) antes da decisão do pedido (DV-04). */
export const CLOSED_BY_DIRECT_WITHDRAWAL = 'Encerrada por retirada direta';
export type WithdrawalRequestStatus = 'Pendente' | 'Efetivada' | typeof CLOSED_BY_DIRECT_WITHDRAWAL;

export interface ParticipantWithdrawalRequest {
  requestId: number | string;
  studyId: number | string;
  participationId: number | string;
  requestStatus: WithdrawalRequestStatus;
  requestedAt: string;
  completedAt: string | null;
  reason: string | null;
  participationStatus: 'Ativo' | 'Retirado';
}

export interface ParticipantWithdrawalService {
  readonly simulated: boolean;
  getForParticipation(
    client: AuthenticatedHttpClient,
    participation: ParticipantStudy,
  ): Promise<ParticipantWithdrawalRequest | null>;
  requestWithdrawal(
    client: AuthenticatedHttpClient,
    participation: ParticipantStudy,
    reason: string | null,
  ): Promise<ParticipantWithdrawalRequest>;
}

function isIdentifier(value: unknown): value is number | string {
  return (typeof value === 'string' && value.trim().length > 0)
    || (typeof value === 'number' && Number.isInteger(value) && value > 0);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

export function isParticipantWithdrawalRequest(value: unknown): value is ParticipantWithdrawalRequest {
  if (!isRecord(value)
    || !isIdentifier(value.requestId)
    || !isIdentifier(value.studyId)
    || !isIdentifier(value.participationId)
    || (value.requestStatus !== 'Pendente' && value.requestStatus !== 'Efetivada'
      && value.requestStatus !== CLOSED_BY_DIRECT_WITHDRAWAL)
    || !isTimestamp(value.requestedAt)
    || !(value.completedAt === null || isTimestamp(value.completedAt))
    || !(value.reason === null || typeof value.reason === 'string')) return false;

  if (value.requestStatus === 'Pendente') {
    // APIs anteriores à DV-04 mantinham o pedido Pendente após uma retirada direta (RF16);
    // a participação Retirado continua aceita para não quebrar o acompanhamento.
    return value.completedAt === null
      && (value.participationStatus === 'Ativo' || value.participationStatus === 'Retirado');
  }
  return value.completedAt !== null && value.participationStatus === 'Retirado';
}

export function withdrawalRequestMatchesParticipation(
  request: ParticipantWithdrawalRequest,
  participation: ParticipantStudy,
): boolean {
  return String(request.studyId) === participation.study.id
    && String(request.participationId) === participation.participationId;
}

export const participantWithdrawalService: ParticipantWithdrawalService = {
  simulated: false,
  async getForParticipation(client, participation) {
    const data = await client.get('/me/studies');
    if (!Array.isArray(data)) throw new Error('O servidor retornou uma lista de estudos inválida.');
    const current = data.find(value => isRecord(value)
      && isRecord(value.study)
      && String(value.participationId) === participation.participationId
      && String(value.study.id) === participation.study.id);
    if (!current) return null;
    const request = current.withdrawalRequest;
    if (request === null || request === undefined) return null;
    if (!isParticipantWithdrawalRequest(request)
      || !withdrawalRequestMatchesParticipation(request, participation)) {
      throw new Error('O serviço retornou dados inválidos para esta participação.');
    }
    return request;
  },
  async requestWithdrawal(client, participation, reason) {
    if (participation.participationStatus !== 'Ativo') {
      throw new Error('Esta participação não está ativa para uma nova solicitação.');
    }
    const body = reason?.trim() ? { reason: reason.trim() } : {};
    const data = await client.post(
      `/me/participations/${encodeURIComponent(participation.participationId)}/withdrawal-requests`,
      body,
    );
    if (!isParticipantWithdrawalRequest(data)
      || !withdrawalRequestMatchesParticipation(data, participation)
      || data.requestStatus !== 'Pendente'
      || data.participationStatus !== 'Ativo') {
      throw new Error('O serviço retornou uma resposta inválida para a solicitação.');
    }
    return data;
  },
};
