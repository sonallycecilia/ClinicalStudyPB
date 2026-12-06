import type { AuthenticatedHttpClient } from '../api/http';
import type { ParticipantStudyConsentService } from '../consent/participantStudyConsentApi';
import type { ParticipantStudiesService, ParticipantStudy } from '../studies/participantStudiesApi';

export const DEMO_STUDY_ID = 'demo-consent-study-001';
export const DEMO_PARTICIPATION_ID = 'demo-consent-participation-001';

const demoConsentText = [
  '1. Sobre este cenário demonstrativo\nEste estudo e este termo são fictícios e existem apenas para demonstrar a funcionalidade de consentimento por estudo no aplicativo ClinicalStudyPB. Não representam uma pesquisa real.',
  '2. Finalidade\nA finalidade é permitir a visualização das telas de leitura, recusa e aceite. Nenhuma decisão clínica ou avaliação de saúde é realizada.',
  '3. Atividades\nA participação neste cenário consiste somente em navegar pelo aplicativo e testar seus controles. Não há procedimentos, tratamentos, exames ou atividades clínicas.',
  '4. Dados e privacidade\nNão informe dados pessoais ou de saúde neste cenário. A confirmação simulada fica apenas na memória durante a sessão do aplicativo; não é enviada nem salva no servidor ou em armazenamento persistente.',
  '5. Escolha do participante\nA escolha é voluntária. “Agora não” retorna à lista e mantém este termo pendente. “Li e aceito” confirma somente a simulação local, sem produzir inclusão real em estudo, atendimento ou benefício médico.',
].join('\n\n');

const demoStudy: ParticipantStudy = {
  participationId: DEMO_PARTICIPATION_ID,
  participationStatus: 'Ativo',
  includedAt: '2026-12-01T00:00:00.000Z',
  withdrawnAt: null,
  study: {
    id: DEMO_STUDY_ID,
    code: 'DEMO-MOB-001',
    title: 'Estudo Demonstrativo de Teste Mobile',
    objective: 'Demonstrar o fluxo de leitura e aceite do termo de participação no aplicativo. Cenário inteiramente fictício, sem atividades clínicas.',
    startDate: '2026-12-01',
    endDate: '2027-12-01',
    status: 'recrutamento',
    researcher: 'Equipe acadêmica (fictício)',
  },
};

let acceptedAtByClient = new WeakMap<AuthenticatedHttpClient, string>();

export function isParticipantStudyDemoEnabled(): boolean {
  return __DEV__ && process.env.EXPO_PUBLIC_DEMO_STUDY === '1';
}

export function resetParticipantStudyDemo(): void {
  acceptedAtByClient = new WeakMap<AuthenticatedHttpClient, string>();
}

function assertDemoStudy(studyId: string): void {
  if (studyId !== DEMO_STUDY_ID) {
    throw new Error('Este estudo não está disponível no cenário demonstrativo local.');
  }
}

export const participantStudyDemoStudiesService: ParticipantStudiesService = {
  async listForAuthenticatedParticipant(_client) {
    return [{ ...demoStudy, study: { ...demoStudy.study } }];
  },
};

export const participantStudyDemoConsentService: ParticipantStudyConsentService = {
  async getForStudy(client, studyId) {
    assertDemoStudy(studyId);
    const aceitoEm = acceptedAtByClient.get(client);
    return {
      estudo_id: DEMO_STUDY_ID,
      versao: '1.0',
      texto: demoConsentText,
      estado: aceitoEm ? 'aceito' : 'pendente',
      ...(aceitoEm ? { aceito_em: aceitoEm } : {}),
    };
  },

  async registerAcceptance(client, studyId, version) {
    assertDemoStudy(studyId);
    if (version !== '1.0') {
      throw new Error('A versão não está disponível no cenário demonstrativo local.');
    }
    const aceito_em = acceptedAtByClient.get(client) ?? new Date().toISOString();
    acceptedAtByClient.set(client, aceito_em);
    return { estudo_id: DEMO_STUDY_ID, versao: '1.0', estado: 'aceito', aceito_em };
  },
};
