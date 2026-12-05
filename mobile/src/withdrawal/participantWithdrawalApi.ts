import type { AuthenticatedHttpClient } from '../api/http';
import { isParticipantStudyDemoEnabled } from '../demo/participantStudyDemoApi';
import { participantWithdrawalDemoService } from '../demo/participantWithdrawalDemoApi';
import type { ParticipantStudy } from '../studies/participantStudiesApi';
import { isRecord } from '../api/validation';

export type WithdrawalRequestStatus = 'Pendente' | 'Efetivada';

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
    || (value.requestStatus !== 'Pendente' && value.requestStatus !== 'Efetivada')
    || !isTimestamp(value.requestedAt)
    || !(value.completedAt === null || isTimestamp(value.completedAt))
    || !(value.reason === null || typeof value.reason === 'string')) return false;

  if (value.requestStatus === 'Pendente') {
    return value.completedAt === null && value.participationStatus === 'Ativo';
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

const disabledService: ParticipantWithdrawalService = {
  simulated: false,
  async getForParticipation() {
    throw new Error('A simulação local de retirada está desabilitada. A integração real está prevista para S4-MOB-05.');
  },
  async requestWithdrawal() {
    throw new Error('A simulação local de retirada está desabilitada. A integração real está prevista para S4-MOB-05.');
  },
};

export const participantWithdrawalService: ParticipantWithdrawalService = {
  get simulated() {
    return isParticipantStudyDemoEnabled();
  },
  async getForParticipation(client, participation) {
    if (!isParticipantStudyDemoEnabled()) return disabledService.getForParticipation(client, participation);
    return participantWithdrawalDemoService.getForParticipation(client, participation);
  },
  async requestWithdrawal(client, participation, reason) {
    if (!isParticipantStudyDemoEnabled()) return disabledService.requestWithdrawal(client, participation, reason);
    return participantWithdrawalDemoService.requestWithdrawal(client, participation, reason);
  },
};
