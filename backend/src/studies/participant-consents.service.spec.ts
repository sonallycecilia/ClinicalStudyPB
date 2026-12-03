import { jest } from '@jest/globals';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import type pg from 'pg';
import type { DatabaseService } from '../database/database.service.js';
import {
  ParticipantConsentsService,
  ParticipantConsentTerm,
} from './participant-consents.service.js';

describe('ParticipantConsentsService — falhas sem aceite parcial', () => {
  const studyId = '00000000-0000-4000-8000-000000000001';
  const userId = '00000000-0000-4000-8000-000000000002';
  let query: jest.Mock<
    (
      sql: string,
      values?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>
  >;
  let service: ParticipantConsentsService;

  beforeEach(() => {
    query = jest.fn();
    const database = {
      query,
      transaction: async <T>(
        operation: (client: pg.PoolClient) => Promise<T>,
      ) => operation({ query } as unknown as pg.PoolClient),
    };
    service = new ParticipantConsentsService(
      database as unknown as DatabaseService,
      new ParticipantConsentTerm(),
    );
  });

  it('recusa consulta sem inclusão antes de consultar aceites', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.get(studyId, userId)).rejects.toThrow(
      ForbiddenException,
    );
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]![1]).toEqual([userId, studyId]);
  });

  it('recusa gravação sem inclusão antes de validar versão ou escrever', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(service.accept(studyId, '0.9', userId)).rejects.toThrow(
      ForbiddenException,
    );
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('devolve versão vigente para releitura, sem escrever no conflito', async () => {
    query.mockResolvedValueOnce({ rows: [{ titulo: 'Estudo de teste' }] });
    try {
      await service.accept(studyId, '0.9', userId);
      throw new Error('Deveria rejeitar versão antiga');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        statusCode: 409,
        estudo_id: studyId,
        versao: '1.0',
        texto: expect.stringContaining('Estudo de teste'),
      });
    }
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('propaga falha na consulta, sem informar pendência ou aceite indevidamente', async () => {
    const failure = new Error('PostgreSQL indisponível');
    query
      .mockResolvedValueOnce({ rows: [{ titulo: 'Estudo de teste' }] })
      .mockRejectedValueOnce(failure);
    await expect(service.get(studyId, userId)).rejects.toBe(failure);
  });

  it('propaga falha na gravação, sem confirmar aceite', async () => {
    const failure = new Error('Falha de persistência');
    query
      .mockResolvedValueOnce({ rows: [{ titulo: 'Estudo de teste' }] })
      .mockRejectedValueOnce(failure);
    await expect(service.accept(studyId, '1.0', userId)).rejects.toBe(failure);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
