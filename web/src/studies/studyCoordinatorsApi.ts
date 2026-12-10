import { backendMessage } from '../participants/apiErrors';
import type { User } from '../types';
import type { AuthenticatedRequest, Study } from './studiesApi';

/** Resumo do Coordenador devolvido por /studies/:studyId/coordinators (CoordinatorSummaryResponseDto). */
export interface CoordinatorSummary {
  id: string;
  name: string;
  email: string;
}

/** StudyCoordinatorResponseDto: zero ou um Coordenador vigente por estudo (V1). */
export interface StudyCoordinatorAssignment {
  studyId: string;
  coordinator: CoordinatorSummary | null;
}

/** AdminStudySummaryResponseDto de GET /admin/studies: sem protocolo, participantes ou dados clínicos. */
export interface AdminStudySummary extends Pick<Study, 'id' | 'code' | 'title' | 'status'> {
  coordinator: CoordinatorSummary | null;
}

/** Erro com o status HTTP, para a tela diferenciar 404, 403 e conflitos (409). */
export class StudyCoordinatorsApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'StudyCoordinatorsApiError';
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isStudyId = (value: string) => UUID_PATTERN.test(value.trim());

const fallbackByStatus: Record<number, string> = {
  401: 'Sua sessão expirou. Faça login novamente.',
  403: 'Somente Administradores podem gerenciar os Coordenadores dos estudos.',
  404: 'Estudo ou conta de Coordenador não encontrado.',
  409: 'O Coordenador deste estudo foi alterado por outra operação. Os dados foram atualizados; revise antes de continuar.',
};

async function coordinatorsRequest<T>(request: AuthenticatedRequest, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await request(path, init);
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === 'AbortError') throw reason;
    throw new StudyCoordinatorsApiError('Não foi possível comunicar com o servidor. Tente novamente.', 0);
  }
  if (response.status >= 500) {
    throw new StudyCoordinatorsApiError('Ocorreu um erro inesperado no servidor. Tente novamente em alguns instantes.', response.status);
  }
  if (!response.ok) {
    const detail = backendMessage(await response.json().catch(() => null));
    throw new StudyCoordinatorsApiError(detail || fallbackByStatus[response.status] || `Falha na API (HTTP ${response.status}).`, response.status);
  }
  return await response.json() as T;
}

const coordinatorsPath = (studyId: string) => `/studies/${encodeURIComponent(studyId)}/coordinators`;
/** Controle otimista: o vínculo exibido na tela; `none` quando o estudo está sem Coordenador. */
const expectedQuery = (expected: string | null) => `?expectedCoordinatorId=${encodeURIComponent(expected ?? 'none')}`;

export const studyCoordinatorsApi = {
  /** GET /admin/studies: todas as fases, ordenadas por código; não paginado. */
  listStudies: (request: AuthenticatedRequest, signal?: AbortSignal) =>
    coordinatorsRequest<AdminStudySummary[]>(request, '/admin/studies', { signal }),
  /** Atribui ou substitui atomicamente; 409 se o vínculo vigente diferir de `expected`, 400 para conta inativa ou sem perfil. */
  assign: (request: AuthenticatedRequest, studyId: string, coordinatorId: string, expected: string | null) =>
    coordinatorsRequest<StudyCoordinatorAssignment>(request, `${coordinatorsPath(studyId)}/${encodeURIComponent(coordinatorId)}${expectedQuery(expected)}`, { method: 'PUT' }),
  remove: (request: AuthenticatedRequest, studyId: string, expected: string | null) =>
    coordinatorsRequest<StudyCoordinatorAssignment>(request, `${coordinatorsPath(studyId)}${expectedQuery(expected)}`, { method: 'DELETE' }),
  /**
   * GET /users (não paginado): todas as contas Coordenador, ativas e inativas. A situação identifica
   * vínculos de contas inativadas depois da atribuição; somente as ativas podem ser selecionadas.
   */
  listCoordinatorAccounts: async (request: AuthenticatedRequest, signal?: AbortSignal) => {
    const users = await coordinatorsRequest<User[]>(request, '/users', { signal });
    return users
      .filter((user) => user.role === 'Coordenador')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },
};
