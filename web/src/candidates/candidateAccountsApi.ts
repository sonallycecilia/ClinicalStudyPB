import type { AuthenticatedRequest } from '../studies/studiesApi';
import type { CandidateAccountSelection, CandidatePersonOption } from './candidateValidation';

export class CandidateAccountsApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'CandidateAccountsApiError';
  }
}

function isCandidatePerson(value: unknown): value is CandidatePersonOption {
  if (!value || typeof value !== 'object') return false;
  const person = value as Partial<CandidatePersonOption>;
  return typeof person.id === 'string' && person.id.length > 0
    && typeof person.name === 'string'
    && typeof person.email === 'string';
}

async function listEligibleParticipants(request: AuthenticatedRequest, signal?: AbortSignal): Promise<CandidateAccountSelection> {
  let response: Response;
  try {
    response = await request('/users/eligible-participants', { signal });
  } catch {
    throw new CandidateAccountsApiError('Não foi possível carregar as contas de participantes. Verifique a conexão e tente novamente.');
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const messages: Record<number, string> = {
      401: 'Sua sessão expirou ou é inválida. Entre novamente para continuar.',
      403: 'Você não tem permissão para consultar as contas de participantes.',
    };
    throw new CandidateAccountsApiError(messages[response.status] ?? 'Não foi possível carregar as contas de participantes. Tente novamente.', response.status);
  }
  if (!Array.isArray(body) || !body.every(isCandidatePerson)) {
    throw new CandidateAccountsApiError('O servidor retornou uma lista de contas inválida. Tente novamente.');
  }
  return { people: body };
}

export const candidateAccountsApi = { listEligibleParticipants };
