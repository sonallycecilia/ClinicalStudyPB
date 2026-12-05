import { describe, expect, it, vi } from 'vitest';
import { candidateAccountsApi } from './candidateAccountsApi';

const participants = [{ id: 'user-1', name: 'Ana Silva', email: 'ana@example.com' }];

describe('candidateAccountsApi', () => {
  it('consulta contas de participantes elegíveis pelo endpoint autorizado', async () => {
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(participants)));
    const signal = new AbortController().signal;
    await expect(candidateAccountsApi.listEligibleParticipants(request, signal)).resolves.toEqual({ people: participants });
    expect(request).toHaveBeenCalledWith('/users/eligible-participants', { signal });
  });

  it.each([
    [401, 'Sua sessão expirou ou é inválida. Entre novamente para continuar.'],
    [403, 'Você não tem permissão para consultar as contas de participantes.'],
    [500, 'Não foi possível carregar as contas de participantes. Tente novamente.'],
  ])('apresenta mensagem adequada para HTTP %s', async (status, message) => {
    const request = vi.fn().mockResolvedValue(new Response('{}', { status: Number(status) }));
    await expect(candidateAccountsApi.listEligibleParticipants(request)).rejects.toMatchObject({ status, message });
  });

  it('rejeita resposta inválida e comunica falha de rede', async () => {
    const invalid = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ id: 'user-1', name: 'Ana' }])));
    await expect(candidateAccountsApi.listEligibleParticipants(invalid)).rejects.toThrow('lista de contas inválida');
    await expect(candidateAccountsApi.listEligibleParticipants(vi.fn().mockRejectedValue(new Error('offline'))))
      .rejects.toThrow('Não foi possível carregar as contas de participantes');
  });
});
