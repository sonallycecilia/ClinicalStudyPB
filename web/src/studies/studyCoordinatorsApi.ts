import { backendMessage } from '../participants/apiErrors';
import type { User } from '../types';
import type { AuthenticatedRequest } from './studiesApi';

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
  409: 'Outra alteração do vínculo está em andamento para este estudo. Atualize e tente novamente.',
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

export const studyCoordinatorsApi = {
  get: (request: AuthenticatedRequest, studyId: string, signal?: AbortSignal) =>
    coordinatorsRequest<StudyCoordinatorAssignment>(request, coordinatorsPath(studyId), { signal }),
  /** Atribui ou substitui atomicamente; a API recusa conta inativa ou sem perfil Coordenador (400). */
  assign: (request: AuthenticatedRequest, studyId: string, coordinatorId: string) =>
    coordinatorsRequest<StudyCoordinatorAssignment>(request, `${coordinatorsPath(studyId)}/${encodeURIComponent(coordinatorId)}`, { method: 'PUT' }),
  remove: (request: AuthenticatedRequest, studyId: string) =>
    coordinatorsRequest<StudyCoordinatorAssignment>(request, coordinatorsPath(studyId), { method: 'DELETE' }),
  /** GET /users não é paginado; somente contas ativas com perfil Coordenador podem ser vinculadas. */
  listActiveCoordinators: async (request: AuthenticatedRequest, signal?: AbortSignal) => {
    const users = await coordinatorsRequest<User[]>(request, '/users', { signal });
    return users
      .filter((user) => user.role === 'Coordenador' && user.status === 'Ativo')
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  },
};
