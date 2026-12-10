/** Formatos compatíveis com o Study retornado pelo backend NestJS. */
export type StudyStatus = 'planejamento' | 'recrutamento' | 'execução' | 'encerrado';
export type StudyKind = 'Estudo observacional' | 'Estudo longitudinal';
export interface Study {
  id: string;
  code: string;
  title: string;
  objective: string;
  researcherId: string;
  researcher: string;
  startDate: string;
  endDate: string;
  participantLimit: number;
  participantsLinked: number;
  status: StudyStatus;
  kind: StudyKind;
  symbol: 'moon' | 'heart' | 'activity';
}
export type StudyInput = Pick<Study, 'title' | 'objective' | 'startDate' | 'endDate' | 'participantLimit' | 'participantsLinked'>;
/** Erro da API de estudos com o status HTTP, para tratar 403/404 (vínculo revogado ou estudo fora do escopo). */
export class StudiesApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'StudiesApiError';
  }
}
export type AuthenticatedRequest = (path: string, options?: RequestInit) => Promise<Response>;

async function studiesRequest<T>(request: AuthenticatedRequest, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await request(path, init);
  } catch {
    throw new Error('Não foi possível conectar à API de estudos. Verifique se o backend está ligado.');
  }
  if (response.status >= 500) throw new StudiesApiError('Ocorreu um erro inesperado no servidor. Tente novamente em alguns instantes.', response.status);
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const detail = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new StudiesApiError(detail || `Falha na API de estudos (HTTP ${response.status}).`, response.status);
  }
  return await response.json() as T;
}

export const studiesApi = {
  list: (request: AuthenticatedRequest, signal?: AbortSignal) => studiesRequest<Study[]>(request, '/studies', { signal }),
  listAvailableForRecruitment: (request: AuthenticatedRequest, signal?: AbortSignal) =>
    studiesRequest<Pick<Study, 'id' | 'title'>[]>(request, '/studies/disponiveis-recrutamento', { signal }),
  detail: (request: AuthenticatedRequest, id: string) => studiesRequest<Study>(request, `/studies/${encodeURIComponent(id)}`),
  create: (request: AuthenticatedRequest, input: StudyInput) => studiesRequest<Study>(request, '/studies', {
    method: 'POST', body: JSON.stringify(input), headers: { 'Content-Type': 'application/json' },
  }),
  update: (request: AuthenticatedRequest, id: string, input: StudyInput) => studiesRequest<Study>(request, `/studies/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify(input), headers: { 'Content-Type': 'application/json' },
  }),
  /** PATCH /studies/:id/status com { status }; o backend valida a transição e devolve o estudo atualizado. */
  transitionStatus: (request: AuthenticatedRequest, id: string, status: StudyStatus) => studiesRequest<Study>(request, `/studies/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', body: JSON.stringify({ status }), headers: { 'Content-Type': 'application/json' },
  }),
};
