import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import { participantStudyConsentService } from '../../consent/participantStudyConsentApi';
import {
  DEMO_STUDY_ID,
  isParticipantStudyDemoEnabled,
  participantStudyDemoConsentService,
  resetParticipantStudyDemo,
} from '../participantStudyDemoApi';
import { participantStudiesService } from '../../studies/participantStudiesApi';

const previousMode = process.env.EXPO_PUBLIC_DEMO_STUDY;

function createClient(): AuthenticatedHttpClient & {
  get: jest.Mock<AuthenticatedHttpClient['get']>;
  post: jest.Mock<AuthenticatedHttpClient['post']>;
} {
  return {
    get: jest.fn<AuthenticatedHttpClient['get']>(),
    post: jest.fn<AuthenticatedHttpClient['post']>(),
  };
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_DEMO_STUDY = '1';
  resetParticipantStudyDemo();
});

afterEach(() => {
  if (previousMode === undefined) delete process.env.EXPO_PUBLIC_DEMO_STUDY;
  else process.env.EXPO_PUBLIC_DEMO_STUDY = previousMode;
  resetParticipantStudyDemo();
});

describe('adaptador de demonstração de consentimento por estudo', () => {
  it('exige a configuração explícita e o ambiente de desenvolvimento', () => {
    expect(isParticipantStudyDemoEnabled()).toBe(__DEV__);
    process.env.EXPO_PUBLIC_DEMO_STUDY = '0';
    expect(isParticipantStudyDemoEnabled()).toBe(false);
  });

  it('fornece somente o estudo fictício sem consultar a lista real', async () => {
    const client = createClient();
    const studies = await participantStudiesService.listForAuthenticatedParticipant(client);

    expect(studies).toHaveLength(1);
    expect(studies[0].study).toEqual(expect.objectContaining({
      id: DEMO_STUDY_ID,
      code: 'DEMO-MOB-001',
      title: 'Estudo Demonstrativo de Teste Mobile',
    }));
    expect(client.get).not.toHaveBeenCalled();
  });

  it('mantém o termo pendente ao consultar sem aceitar e confirma somente em memória por sessão', async () => {
    const firstSession = createClient();
    const anotherSession = createClient();

    const pending = await participantStudyConsentService.getForStudy(firstSession, DEMO_STUDY_ID);
    expect(pending).toEqual(expect.objectContaining({
      estudo_id: DEMO_STUDY_ID,
      versao: '1.0',
      estado: 'pendente',
    }));
    expect(pending.texto.split('\n\n')).toHaveLength(5);
    expect((await participantStudyDemoConsentService.getForStudy(firstSession, DEMO_STUDY_ID)).estado).toBe('pendente');

    const accepted = await participantStudyConsentService.registerAcceptance(firstSession, DEMO_STUDY_ID, '1.0');
    expect(accepted).toEqual(expect.objectContaining({ estado: 'aceito', versao: '1.0' }));
    expect((await participantStudyConsentService.getForStudy(firstSession, DEMO_STUDY_ID)).estado).toBe('aceito');
    expect((await participantStudyConsentService.getForStudy(anotherSession, DEMO_STUDY_ID)).estado).toBe('pendente');
    expect(firstSession.get).not.toHaveBeenCalled();
    expect(firstSession.post).not.toHaveBeenCalled();
  });

  it('usa exclusivamente os serviços reais quando a demonstração está desabilitada', async () => {
    process.env.EXPO_PUBLIC_DEMO_STUDY = '0';
    const client = createClient();
    const realStudies = [{
      participationId: 'real-participation',
      participationStatus: 'Ativo' as const,
      includedAt: '2026-12-01T00:00:00.000Z',
      withdrawnAt: null,
      study: {
        id: 'real-study', code: 'REAL-001', title: 'Estudo real', objective: 'Objetivo',
        startDate: '2026-12-01', endDate: '2027-12-01', status: 'recrutamento' as const, researcher: 'Pesquisador',
      },
    }];
    const realConsent = {
      estudo_id: 'real-study', versao: '2.0', texto: 'Termo real', estado: 'pendente',
    };
    const registration = {
      estudo_id: 'real-study', versao: '2.0', estado: 'aceito', aceito_em: '2026-12-04T10:00:00.000Z',
    };
    client.get.mockImplementation(async path => path === '/me/studies' ? realStudies : realConsent);
    client.post.mockResolvedValue(registration);

    await expect(participantStudiesService.listForAuthenticatedParticipant(client)).resolves.toEqual(realStudies);
    await expect(participantStudyConsentService.getForStudy(client, 'real-study')).resolves.toEqual(realConsent);
    await expect(participantStudyConsentService.registerAcceptance(client, 'real-study', '2.0')).resolves.toEqual(registration);
    expect(client.get).toHaveBeenNthCalledWith(1, '/me/studies');
    expect(client.get).toHaveBeenNthCalledWith(2, '/me/consents?estudo_id=real-study');
    expect(client.post).toHaveBeenCalledWith('/me/consents', { estudo_id: 'real-study', versao: '2.0' });
  });

  it('recusa identificadores de estudo e versões que não pertencem ao cenário local', async () => {
    const client = createClient();
    await expect(participantStudyDemoConsentService.getForStudy(client, 'real-study'))
      .rejects.toThrow('não está disponível');
    await expect(participantStudyDemoConsentService.registerAcceptance(client, DEMO_STUDY_ID, '2.0'))
      .rejects.toThrow('versão não está disponível');
  });
});
