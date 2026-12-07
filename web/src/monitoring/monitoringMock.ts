import type { DecisionResult, DecisionStatus, GroupCount, PendingRequest, RequestAction, RequestKind, StudyIndicators, StudyReport } from './monitoringApi';

/** Dados fictícios de dois estudos distintos, coerentes entre painel e relatório. Ativado por VITE_MONITORING_MOCK=true. */
const enabled = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_MONITORING_MOCK === 'true';

interface MockStudy {
  title: string;
  candidates: number;
  included: number;
  withdrawn: number;
  vacancies: number;
  recruitment: GroupCount[];
  visits: GroupCount[];
}
const studies: Record<string, MockStudy> = {
  'mock-sono': {
    title: 'Qualidade do sono', candidates: 9, included: 4, withdrawn: 1, vacancies: 6,
    recruitment: [{ status: 'Incluído', count: 4 }, { status: 'Inelegível', count: 3 }, { status: 'Em avaliação', count: 2 }],
    visits: [{ status: 'Realizada', count: 7 }, { status: 'Agendada', count: 2 }, { status: 'Ausente', count: 1 }],
  },
  'mock-pressao': { title: 'Pressão arterial', candidates: 0, included: 0, withdrawn: 0, vacancies: 20, recruitment: [], visits: [] },
};
const countOf = (rows: GroupCount[], status: string) => rows.find((row) => row.status === status)?.count ?? 0;

function indicatorsOf(studyId: string): StudyIndicators {
  const info = studies[studyId];
  if (!info) throw new Error('mock');
  return {
    studyId, candidates: info.candidates, included: info.included, vacancies: info.vacancies,
    visitsRealized: countOf(info.visits, 'Realizada'), visitsPending: countOf(info.visits, 'Agendada'),
    dropoutRate: info.included === 0 ? null : Math.round((info.withdrawn / info.included) * 1000) / 10,
  };
}

function seedRequests(): PendingRequest[] {
  return [
    { key: 'reagendamento:rq-1', id: 'rq-1', kind: 'Reagendamento', studyId: 'mock-sono', participationId: 'ms-1', scheduledVisitId: 'mv-3', participantName: 'Bianca Oliveira', visitName: '3. Retorno', currentDate: '2026-12-04', suggestedDate: '2026-12-07', requestedAt: null, reason: 'Conflito de horário' },
    { key: 'retirada:rq-2', id: 'rq-2', kind: 'Retirada', studyId: 'mock-sono', participationId: 'ms-2', scheduledVisitId: null, participantName: 'Lucas Martins', visitName: null, currentDate: null, suggestedDate: null, requestedAt: '2026-12-03T09:30:00.000Z', reason: 'Mudança de cidade' },
  ];
}
let requests = seedRequests();

export const monitoringMock = {
  enabled,
  studies: [{ id: 'mock-sono', title: 'Qualidade do sono', status: 'execução' as const }, { id: 'mock-pressao', title: 'Pressão arterial', status: 'recrutamento' as const }],
  indicators: indicatorsOf,
  report(studyId: string): StudyReport {
    const info = studies[studyId];
    if (!info) throw new Error('mock');
    return { studyId, studyTitle: info.title, generatedAt: '2026-12-05T11:00:00.000Z', summary: indicatorsOf(studyId), recruitment: info.recruitment, visits: info.visits };
  },
  pending: (studyId: string): PendingRequest[] => requests.filter((item) => item.studyId === studyId),
  decide(studyId: string, kind: RequestKind, requestId: string, action: RequestAction): DecisionResult {
    const target = requests.find((item) => item.id === requestId && item.kind === kind && item.studyId === studyId);
    if (!target) throw Object.assign(new Error('Este pedido já foi processado.'), { status: 409 });
    requests = requests.filter((item) => item !== target);
    const status: DecisionStatus = action === 'Efetivar' ? 'Efetivada' : action === 'Aceitar' ? 'Aceita' : 'Recusada';
    return { id: requestId, status };
  },
  reset() { requests = seedRequests(); },
};
