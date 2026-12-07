import type { StudyIndicators, StudyReport } from './monitoringApi';

export const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;

/** Corpo de GET /studies/{id}/dashboard (contrato S4-PO-01). */
export const dashboardWire = (studyId: string, overrides: Record<string, unknown> = {}) => ({
  studyId, candidateCount: 9, includedCount: 4, availableSlots: 6, completedVisitCount: 7, pendingVisitCount: 2, withdrawalRatePercent: 25.0, ...overrides,
});

/** Corpo de GET /studies/{id}/report (contrato S4-PO-01). */
export const reportWire = (studyId: string, title = 'Qualidade do sono', overrides: Record<string, unknown> = {}) => ({
  study: { id: studyId, title }, generatedAt: '2026-12-02T09:30:00-03:00',
  summary: { candidateCount: 9, includedCount: 4, availableSlots: 6, completedVisitCount: 7, pendingVisitCount: 2, withdrawalRatePercent: 25.0 },
  recruitment: [{ status: 'Incluído', count: 4 }, { status: 'Inelegível', count: 3 }, { status: 'Em avaliação', count: 2 }],
  visits: [{ status: 'Realizada', count: 7 }, { status: 'Agendada', count: 2 }, { status: 'Ausente', count: 1 }],
  ...overrides,
});
export const emptyReportWire = (studyId: string, title = 'Pressão arterial') => reportWire(studyId, title, {
  summary: { candidateCount: 0, includedCount: 0, availableSlots: 20, completedVisitCount: 0, pendingVisitCount: 0, withdrawalRatePercent: null },
  recruitment: [], visits: [],
});

/** Modelo da tela correspondente a `dashboardWire` / `reportWire` com os valores padrão. */
export const indicators = (studyId: string, overrides: Partial<StudyIndicators> = {}): StudyIndicators => ({
  studyId, candidates: 9, included: 4, vacancies: 6, visitsRealized: 7, visitsPending: 2, dropoutRate: 25, ...overrides,
});
export const report = (studyId: string, title = 'Qualidade do sono'): StudyReport => ({
  studyId, studyTitle: title, generatedAt: '2026-12-02T09:30:00-03:00', summary: indicators(studyId),
  recruitment: [{ status: 'Incluído', count: 4 }, { status: 'Inelegível', count: 3 }, { status: 'Em avaliação', count: 2 }],
  visits: [{ status: 'Realizada', count: 7 }, { status: 'Agendada', count: 2 }, { status: 'Ausente', count: 1 }],
});

/** Item de GET /studies/{id}/reschedule-requests?status=Pendente. */
export const rescheduleWire = (id: number | string, overrides: Record<string, unknown> = {}) => ({
  requestId: id, scheduledVisitId: 42, requestStatus: 'Pendente', scheduledDate: '2026-12-04', suggestedDate: '2026-12-07', reason: 'Conflito de horário', ...overrides,
});
/** Item de GET /studies/{id}/withdrawal-requests?status=Pendente. */
export const withdrawalWire = (id: number | string, overrides: Record<string, unknown> = {}) => ({
  requestId: id, participationId: 27, requestStatus: 'Pendente', requestedAt: '2026-12-02T13:30:00Z', reason: null, ...overrides,
});
