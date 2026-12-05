import type { DecisionResult, PendingRequest, RequestDecision, StudyIndicators, StudyReport } from './monitoringApi';

/** Dados fictícios de dois estudos distintos, coerentes entre painel e relatório. Ativado por VITE_MONITORING_MOCK=true. */
const enabled = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_MONITORING_MOCK === 'true';

const rate = (withdrawn: number, included: number) => included === 0 ? 0 : Math.round((withdrawn / included) * 1000) / 10;

const participants: Record<string, StudyReport['participants']> = {
  'mock-sono': [
    { participationId: 'ms-1', name: 'Bianca Oliveira', status: 'Ativo', includedAt: '2026-11-03', visitsRealized: 2, visitsPending: 1 },
    { participationId: 'ms-2', name: 'Lucas Martins', status: 'Ativo', includedAt: '2026-11-04', visitsRealized: 1, visitsPending: 1 },
    { participationId: 'ms-3', name: 'Carla Mendes', status: 'Retirado', includedAt: '2026-11-05', visitsRealized: 1, visitsPending: 0 },
    { participationId: 'ms-4', name: 'Rafael Lima', status: 'Concluído', includedAt: '2026-11-06', visitsRealized: 3, visitsPending: 0 },
  ],
  'mock-pressao': [],
};
const meta: Record<string, { title: string; status: string; candidates: number; vacancies: number; absent: number }> = {
  'mock-sono': { title: 'Qualidade do sono', status: 'execução', candidates: 9, vacancies: 6, absent: 1 },
  'mock-pressao': { title: 'Pressão arterial', status: 'recrutamento', candidates: 0, vacancies: 20, absent: 0 },
};

function buildReport(studyId: string): StudyReport {
  const info = meta[studyId];
  if (!info) throw new Error('mock');
  const rows = participants[studyId] ?? [];
  const withdrawn = rows.filter((row) => row.status === 'Retirado').length;
  return {
    studyId, studyTitle: info.title, status: info.status, generatedAt: '2026-12-05T11:00:00.000Z',
    summary: {
      candidates: info.candidates, included: rows.length, vacancies: info.vacancies, withdrawn, dropoutRate: rate(withdrawn, rows.length),
      visitsScheduled: rows.reduce((sum, row) => sum + row.visitsRealized + row.visitsPending, 0) + info.absent,
      visitsRealized: rows.reduce((sum, row) => sum + row.visitsRealized, 0),
      visitsPending: rows.reduce((sum, row) => sum + row.visitsPending, 0),
      visitsAbsent: info.absent,
    },
    participants: rows,
  };
}

function seedRequests(): PendingRequest[] {
  return [
    { id: 'rq-1', studyId: 'mock-sono', participationId: 'ms-1', participantName: 'Bianca Oliveira', type: 'Reagendamento', visitName: '3. Retorno', requestedDate: '2026-12-10T12:30:00.000Z', reason: 'Conflito de horário', createdAt: '2026-12-02T14:00:00.000Z' },
    { id: 'rq-2', studyId: 'mock-sono', participationId: 'ms-2', participantName: 'Lucas Martins', type: 'Retirada', visitName: null, requestedDate: null, reason: 'Mudança de cidade', createdAt: '2026-12-03T09:30:00.000Z' },
  ];
}
let requests = seedRequests();
const decided = new Map<string, RequestDecision>();

export const monitoringMock = {
  enabled,
  studies: [{ id: 'mock-sono', title: 'Qualidade do sono', status: 'execução' as const }, { id: 'mock-pressao', title: 'Pressão arterial', status: 'recrutamento' as const }],
  indicators(studyId: string): StudyIndicators {
    const { summary } = buildReport(studyId);
    return { studyId, candidates: summary.candidates, included: summary.included, vacancies: summary.vacancies, visitsRealized: summary.visitsRealized, visitsPending: summary.visitsPending, dropoutRate: summary.dropoutRate };
  },
  report: buildReport,
  pending: (studyId: string): PendingRequest[] => requests.filter((item) => item.studyId === studyId),
  decide(studyId: string, requestId: string, decision: RequestDecision): DecisionResult {
    const target = requests.find((item) => item.id === requestId && item.studyId === studyId);
    if (!target) throw Object.assign(new Error('Este pedido já foi processado.'), { status: 409 });
    requests = requests.filter((item) => item !== target);
    decided.set(requestId, decision);
    return { id: requestId, status: decision, decidedAt: new Date().toISOString() };
  },
  reset() { requests = seedRequests(); decided.clear(); },
};
