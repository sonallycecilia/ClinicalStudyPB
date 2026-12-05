import type { PendingRequest, StudyIndicators, StudyReport } from './monitoringApi';

export const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;

export const indicators = (studyId: string, overrides: Partial<StudyIndicators> = {}): StudyIndicators => ({
  studyId, candidates: 9, included: 4, vacancies: 6, visitsRealized: 7, visitsPending: 2, dropoutRate: 25, ...overrides,
});

export const report = (studyId: string, title = 'Qualidade do sono', overrides: Partial<StudyReport> = {}): StudyReport => ({
  studyId, studyTitle: title, status: 'execução', generatedAt: '2026-12-05T11:00:00.000Z',
  summary: { candidates: 9, included: 4, vacancies: 6, withdrawn: 1, dropoutRate: 25, visitsScheduled: 10, visitsRealized: 7, visitsPending: 2, visitsAbsent: 1 },
  participants: [
    { participationId: 'p1', name: 'Bianca Oliveira', status: 'Ativo', includedAt: '2026-11-03', visitsRealized: 2, visitsPending: 1 },
    { participationId: 'p2', name: 'Carla Mendes', status: 'Retirado', includedAt: '2026-11-05', visitsRealized: 1, visitsPending: 0 },
  ],
  ...overrides,
});

export const pendingRequest = (studyId: string, id: string, overrides: Partial<PendingRequest> = {}): PendingRequest => ({
  id, studyId, participationId: `part-${id}`, participantName: `Pessoa ${id}`, type: 'Reagendamento', visitName: '3. Retorno',
  requestedDate: '2026-12-10T12:30:00.000Z', reason: 'Conflito de horário', createdAt: '2026-12-02T14:00:00.000Z', ...overrides,
});
