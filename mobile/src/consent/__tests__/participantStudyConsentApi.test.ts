import { describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import { participantStudyConsentService } from '../participantStudyConsentApi';

const studyId = 'e34e7889-4221-4a63-9f15-5e4d60c5955b';
const pending = { estudo_id: studyId, versao: '1.0', texto: 'Termo completo', estado: 'pendente' };

function client(overrides: Partial<AuthenticatedHttpClient> = {}): AuthenticatedHttpClient {
  return {
    get: async () => pending,
    post: async () => ({ estudo_id: studyId, versao: '1.0', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z' }),
    ...overrides,
  };
}

describe('participantStudyConsentService', () => {
  it('consulta o termo da participação autenticada pelo identificador real do estudo', async () => {
    const get = jest.fn<AuthenticatedHttpClient['get']>().mockResolvedValue(pending);
    await expect(participantStudyConsentService.getForStudy(client({ get }), studyId)).resolves.toEqual({
      estudo_id: studyId, versao: '1.0', texto: 'Termo completo', estado: 'pendente',
    });
    expect(get).toHaveBeenCalledWith(`/me/consents?estudo_id=${studyId}`);
  });

  it('envia somente o estudo e a versão definidos pelo contrato PO', async () => {
    const post = jest.fn<AuthenticatedHttpClient['post']>().mockResolvedValue({
      estudo_id: studyId, versao: '1.0', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z',
    });
    await expect(participantStudyConsentService.registerAcceptance(client({ post }), studyId, '1.0')).resolves.toEqual({
      estudo_id: studyId, versao: '1.0', estado: 'aceito', aceito_em: '2026-11-26T12:00:00.000Z',
    });
    expect(post).toHaveBeenCalledWith('/me/consents', { estudo_id: studyId, versao: '1.0' });
  });

  it.each([
    { ...pending, estudo_id: 'other-study' },
    { ...pending, estado: 'Recusado' },
    { ...pending, texto: 42 },
    { ...pending, estado: 'aceito', aceito_em: null },
  ])('rejeita resposta de consulta fora do contrato: %o', async response => {
    await expect(participantStudyConsentService.getForStudy(client({ get: async () => response }), studyId))
      .rejects.toThrow('formato inválido');
  });

  it('rejeita resposta de registro sem estado aceito, versão correspondente ou instante do servidor', async () => {
    const malformed = { estudo_id: studyId, versao: '1.0', estado: 'aceito' };
    await expect(participantStudyConsentService.registerAcceptance(
      client({ post: async () => malformed }), studyId, '1.0',
    )).rejects.toThrow('formato inválido');
  });
});
