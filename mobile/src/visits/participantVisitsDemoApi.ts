import type { AuthenticatedHttpClient } from '../api/http';
import type {
  ParticipantVisitsService,
  Visit,
  VisitConfirmationResponse,
  VisitScope,
} from './participantVisitsApi';

export const DEMO_VISIT_ID = 'demo-mob-confirmation-001';
export const DEMO_STUDY_ID = 'demo-mob-study-001';

let confirmedAt: string | null = null;
let failNextConfirmation = false;

function demoVisit(): Visit {
  const scheduledAt = new Date();
  scheduledAt.setDate(scheduledAt.getDate() + 30);
  scheduledAt.setHours(9, 30, 0, 0);

  return {
    id: DEMO_VISIT_ID,
    participationId: 'demo-mob-participation-001',
    studyId: DEMO_STUDY_ID,
    studyTitle: 'Estudo Demonstrativo de Teste Mobile',
    plannedVisitName: 'Visita prevista de demonstração',
    plannedVisitOrder: 1,
    scheduledAt: scheduledAt.toISOString(),
    status: 'Agendada',
    realizedAt: null,
    attendanceConfirmed: confirmedAt !== null,
    confirmedAt,
    code: 'DEMO-MOB-001',
    location: 'Local fictício de demonstração',
    address: 'Apenas para demonstração local',
    preparation: 'Dados fictícios: não representar esta visita como atendimento real.',
  };
}

export function isParticipantVisitsDemoEnabled(): boolean {
  return __DEV__ && process.env.EXPO_PUBLIC_DEMO_CONFIRMATION === '1';
}

export function isDemoVisit(visit: Visit): boolean {
  return visit.id === DEMO_VISIT_ID && visit.studyId === DEMO_STUDY_ID;
}

export function resetParticipantVisitsDemo(): void {
  confirmedAt = null;
  failNextConfirmation = false;
}

export function setDemoConfirmationFailureOnce(enabled = true): void {
  failNextConfirmation = enabled;
}

export const participantVisitsDemoService: ParticipantVisitsService = {
  async listForAuthenticatedParticipant(scope: VisitScope, _client: AuthenticatedHttpClient): Promise<Visit[]> {
    const visit = demoVisit();
    if (scope === 'history') return [];
    return [visit];
  },

  async confirmAttendance(_client: AuthenticatedHttpClient, scheduledVisitId: string): Promise<VisitConfirmationResponse> {
    await new Promise(resolve => setTimeout(resolve, 500));
    if (scheduledVisitId !== DEMO_VISIT_ID) {
      throw new Error('Não foi possível confirmar sua presença. Tente novamente.');
    }
    if (failNextConfirmation) {
      failNextConfirmation = false;
      throw new Error('Não foi possível confirmar sua presença. Tente novamente.');
    }
    if (confirmedAt === null) confirmedAt = new Date().toISOString();
    return {
      scheduledVisitId: DEMO_VISIT_ID,
      scheduledDate: demoVisit().scheduledAt.slice(0, 10),
      status: 'Agendada',
      attendanceConfirmed: true,
      confirmedAt,
    };
  },
};