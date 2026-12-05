import type { AuthenticatedHttpClient } from '../api/http';
import { hasStrings, invalidListResponse, isDate, isRecord } from '../api/validation';
import {
  isParticipantStudyDemoEnabled,
  participantStudyDemoConsentService,
} from '../demo/participantStudyDemoApi';

export type ParticipantStudyConsentStatus = 'pendente' | 'aceito';

export interface ParticipantStudyConsent {
  estudo_id: string;
  versao: string;
  texto: string;
  estado: ParticipantStudyConsentStatus;
  aceito_em?: string | null;
}

export interface ParticipantStudyConsentRegistration {
  estudo_id: string;
  versao: string;
  estado: 'aceito';
  aceito_em: string;
}

export interface ParticipantStudyConsentService {
  getForStudy(client: AuthenticatedHttpClient, studyId: string): Promise<ParticipantStudyConsent>;
  registerAcceptance(client: AuthenticatedHttpClient, studyId: string, version: string): Promise<ParticipantStudyConsentRegistration>;
}

function isParticipantStudyConsent(value: unknown): value is ParticipantStudyConsent {
  if (!isRecord(value) || !hasStrings(value, ['estudo_id', 'versao', 'texto'])) return false;
  if (value.estado === 'pendente') return value.aceito_em === undefined || value.aceito_em === null;
  return value.estado === 'aceito' && isDate(value.aceito_em);
}

function isParticipantStudyConsentRegistration(value: unknown): value is ParticipantStudyConsentRegistration {
  return isRecord(value)
    && hasStrings(value, ['estudo_id', 'versao'])
    && value.estado === 'aceito'
    && isDate(value.aceito_em);
}

export const participantStudyConsentService: ParticipantStudyConsentService = {
  async getForStudy(client, studyId) {
    if (isParticipantStudyDemoEnabled()) {
      return participantStudyDemoConsentService.getForStudy(client, studyId);
    }
    const data = await client.get(`/me/consents?estudo_id=${encodeURIComponent(studyId)}`);
    if (!isParticipantStudyConsent(data) || data.estudo_id !== studyId) throw invalidListResponse();
    return data;
  },

  async registerAcceptance(client, studyId, version) {
    if (isParticipantStudyDemoEnabled()) {
      return participantStudyDemoConsentService.registerAcceptance(client, studyId, version);
    }
    const data = await client.post('/me/consents', { estudo_id: studyId, versao: version });
    if (!isParticipantStudyConsentRegistration(data)
      || data.estudo_id !== studyId || data.versao !== version) throw invalidListResponse();
    return data;
  },
};
