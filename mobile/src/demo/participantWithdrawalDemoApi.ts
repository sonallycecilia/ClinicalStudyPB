import type { AuthenticatedHttpClient } from '../api/http';
import { DEMO_PARTICIPATION_ID, DEMO_STUDY_ID } from './participantStudyDemoApi';
import type {
  ParticipantWithdrawalRequest,
  ParticipantWithdrawalService,
} from '../withdrawal/participantWithdrawalApi';
import type { ParticipantStudy } from '../studies/participantStudiesApi';

interface StoredRequest {
  reason: string | null;
  response: ParticipantWithdrawalRequest;
}

let requestsByClient = new WeakMap<AuthenticatedHttpClient, Map<string, StoredRequest>>();
let inFlightByClient = new WeakMap<AuthenticatedHttpClient, Map<string, { reason: string | null; promise: Promise<ParticipantWithdrawalRequest> }>>();
let nextRequestId = 1;
let failNextRequest = false;

function requestKey(participation: ParticipantStudy) {
  return `${participation.study.id}:${participation.participationId}`;
}

function assertDemoParticipation(participation: ParticipantStudy) {
  if (participation.study.id !== DEMO_STUDY_ID || participation.participationId !== DEMO_PARTICIPATION_ID) {
    throw new Error('A simulação de retirada está disponível somente para a participação demonstrativa selecionada.');
  }
}

export function resetParticipantWithdrawalDemo() {
  requestsByClient = new WeakMap();
  inFlightByClient = new WeakMap();
  nextRequestId = 1;
  failNextRequest = false;
}

export function setDemoWithdrawalFailureOnce() {
  failNextRequest = true;
}

export const participantWithdrawalDemoService: ParticipantWithdrawalService = {
  simulated: true,

  async getForParticipation(client, participation) {
    assertDemoParticipation(participation);
    return requestsByClient.get(client)?.get(requestKey(participation))?.response ?? null;
  },

  async requestWithdrawal(client, participation, reason) {
    assertDemoParticipation(participation);
    if (participation.participationStatus !== 'Ativo') {
      throw new Error('Esta participação não está ativa para uma nova solicitação.');
    }

    const key = requestKey(participation);
    const normalizedReason = reason?.trim() || null;
    const requests = requestsByClient.get(client) ?? new Map<string, StoredRequest>();
    const existing = requests.get(key);
    if (existing) {
      if (existing.reason === normalizedReason) return existing.response;
      throw new Error('Já existe uma solicitação de retirada pendente para esta participação.');
    }

    const inFlight = inFlightByClient.get(client) ?? new Map<string, { reason: string | null; promise: Promise<ParticipantWithdrawalRequest> }>();
    const pending = inFlight.get(key);
    if (pending) {
      if (pending.reason === normalizedReason) return pending.promise;
      throw new Error('Já existe uma solicitação de retirada sendo enviada para esta participação.');
    }

    const promise = (async () => {
      await new Promise(resolve => setTimeout(resolve, 350));
      if (failNextRequest) {
        failNextRequest = false;
        throw new Error('Não foi possível enviar sua solicitação de retirada. Tente novamente.');
      }

      const response: ParticipantWithdrawalRequest = {
        requestId: nextRequestId++,
        studyId: participation.study.id,
        participationId: participation.participationId,
        requestStatus: 'Pendente',
        requestedAt: new Date().toISOString(),
        completedAt: null,
        reason: normalizedReason,
        participationStatus: 'Ativo',
      };
      requests.set(key, { reason: normalizedReason, response });
      requestsByClient.set(client, requests);
      return response;
    })();

    inFlight.set(key, { reason: normalizedReason, promise });
    inFlightByClient.set(client, inFlight);
    try {
      return await promise;
    } finally {
      if (inFlight.get(key)?.promise === promise) inFlight.delete(key);
    }
  },
};
