import { jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { StudiesService } from './studies.service.js';
import { CandidatesService } from './candidates.service.js';
import { StudyStatus } from './study.types.js';
import type { Candidate } from './candidates.types.js';

const studyId = '00000000-0000-4000-8000-000000000003';
const candidateId = '00000000-0000-4000-8000-000000000004';
const researcherId = '00000000-0000-4000-8000-000000000002';
const inclusionId = '00000000-0000-4000-8000-000000000005';
const exclusionId = '00000000-0000-4000-8000-000000000006';
const criteria = [
  { id: inclusionId, type: 'Inclusão' as const, description: 'Ter 18 anos ou mais.' },
  { id: exclusionId, type: 'Exclusão' as const, description: 'Possuir contraindicação.' },
];

describe('CandidatesService avaliação de elegibilidade', () => {
  let txQuery: jest.Mock<
    (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>
  >;
  let database: {
    transaction: jest.Mock<(operation: (client: PoolClient) => Promise<unknown>) => Promise<unknown>>;
  };
  let studies: {
    assertCoordinatorStudyAccess: jest.Mock<(id: string, userId: string, statuses: readonly StudyStatus[], label: string, client?: unknown) => Promise<unknown>>;
    assertEligibilityStudyAccess: jest.Mock<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>;
    findById: jest.Mock<(id: string, ownerId: string) => Promise<unknown>>;
  };
  let service: CandidatesService;

  beforeEach(() => {
    txQuery = jest.fn<
      (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>
    >();
    const client = { query: txQuery } as unknown as PoolClient;
    database = {
      transaction: jest.fn(async (operation) => operation(client)),
    };
    studies = {
      assertCoordinatorStudyAccess: jest.fn<(id: string, userId: string, statuses: readonly StudyStatus[], label: string, client?: unknown) => Promise<unknown>>()
        .mockResolvedValue({ researcherId, status: StudyStatus.Recrutamento }),
      assertEligibilityStudyAccess: jest.fn<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>()
        .mockResolvedValue({ researcherId }),
      findById: jest.fn<(id: string, ownerId: string) => Promise<unknown>>(),
    };
    service = new CandidatesService(
      database as unknown as DatabaseService,
      studies as unknown as StudiesService,
    );
  });

  function mockSuccessfulAssessment(status: Candidate['status'], evaluations: Record<string, unknown>[]) {
    txQuery
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Em avaliação' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: criteria, rowCount: criteria.length })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: evaluations, rowCount: evaluations.length });
  }

  it('persiste as avaliações e marca como elegível quando atende inclusão e exclusão', async () => {
    const savedEvaluations = [
      { id: 'assessment-1', criterionId: inclusionId, result: 'Atende' },
      { id: 'assessment-2', criterionId: exclusionId, result: 'Não atende' },
    ];
    mockSuccessfulAssessment('Elegível', savedEvaluations);

    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Atende' },
        { criterionId: exclusionId, result: 'Não atende' },
      ],
    }, researcherId)).resolves.toMatchObject({
      candidateId,
      studyId,
      status: 'Elegível',
      evaluations: savedEvaluations,
    });
    expect(studies.assertEligibilityStudyAccess).toHaveBeenCalledWith(studyId, researcherId, true);
    expect(txQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO avaliacoes_elegibilidade')))
      .toHaveLength(2);
    expect(txQuery.mock.calls.find(([sql]) => sql.includes('UPDATE candidatos'))?.[1])
      .toEqual([studyId, candidateId, 'Elegível']);
  });

  it('atualiza as avaliações atuais ao reavaliar sem criar uma linha por resposta anterior', async () => {
    const updatedEvaluations = [
      { id: 'assessment-1', criterionId: inclusionId, result: 'Não atende' },
      { id: 'assessment-2', criterionId: exclusionId, result: 'Não atende' },
    ];
    txQuery
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: criteria, rowCount: criteria.length })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Inelegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: updatedEvaluations, rowCount: updatedEvaluations.length });

    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Não atende' },
        { criterionId: exclusionId, result: 'Não atende' },
      ],
    }, researcherId)).resolves.toMatchObject({
      status: 'Inelegível',
      evaluations: updatedEvaluations,
    });

    const writes = txQuery.mock.calls.filter(([sql]) => sql.includes('INSERT INTO avaliacoes_elegibilidade'));
    expect(writes).toHaveLength(2);
    expect(writes.every(([sql]) => /ON CONFLICT \(id_candidato, id_criterio\)\s+DO UPDATE/.test(sql))).toBe(true);
    expect(writes.map(([, values]) => values?.[3])).toEqual(['Não atende', 'Não atende']);
    expect(txQuery.mock.calls.find(([sql]) => sql.includes('UPDATE candidatos'))?.[1])
      .toEqual([studyId, candidateId, 'Inelegível']);
  });

  it('persiste a reprovação por critério e marca o candidato como inelegível', async () => {
    mockSuccessfulAssessment('Inelegível', []);
    const result = await service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Não atende' },
        { criterionId: exclusionId, result: 'Não atende' },
      ],
    }, researcherId);
    expect(result.status).toBe('Inelegível');
    expect(txQuery.mock.calls.find(([sql]) => sql.includes('UPDATE candidatos'))?.[1])
      .toEqual([studyId, candidateId, 'Inelegível']);
  });

  it('marca como inelegível quando atende a um critério de exclusão', async () => {
    mockSuccessfulAssessment('Inelegível', []);
    const result = await service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Atende' },
        { criterionId: exclusionId, result: 'Atende' },
      ],
    }, researcherId);
    expect(result.status).toBe('Inelegível');
    expect(txQuery.mock.calls.find(([sql]) => sql.includes('UPDATE candidatos'))?.[1])
      .toEqual([studyId, candidateId, 'Inelegível']);
  });

  it('mantém candidato em avaliação se houver respostas pendentes sem reprovação', async () => {
    mockSuccessfulAssessment('Em avaliação', []);
    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Pendente' },
        { criterionId: exclusionId, result: 'Não atende' },
      ],
    }, researcherId)).resolves.toMatchObject({ status: 'Em avaliação' });
  });

  it('impede reavaliar um candidato já incluído sem alterar suas avaliações', async () => {
    txQuery
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Incluído' }], rowCount: 1 });

    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Atende' },
        { criterionId: exclusionId, result: 'Não atende' },
      ],
    }, researcherId)).rejects.toThrow(BadRequestException);

    expect(txQuery).toHaveBeenCalledTimes(2);
    expect(txQuery.mock.calls.some(([sql]) =>
      sql.includes('INSERT INTO avaliacoes_elegibilidade') || sql.includes('UPDATE candidatos'),
    )).toBe(false);
  });

  it('retorna 404 para candidato inexistente ou fora do estudo', async () => {
    txQuery
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [{ criterionId: inclusionId, result: 'Atende' }],
    }, researcherId)).rejects.toThrow(NotFoundException);
    expect(txQuery).toHaveBeenCalledTimes(2);
  });

  it('revalida recrutamento dentro da transação para o Coordenador e registra sua identidade', async () => {
    const coordinatorId = '00000000-0000-4000-8000-000000000099';
    txQuery.mockResolvedValueOnce({ rows: [{ status: StudyStatus.Execucao }], rowCount: 1 });
    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [{ criterionId: inclusionId, result: 'Atende' }],
    }, coordinatorId)).rejects.toThrow('só pode avaliar candidatos de estudos em recrutamento');
    expect(txQuery).toHaveBeenCalledTimes(1);
    txQuery.mockReset();
    mockSuccessfulAssessment('Elegível', []);
    await service.evaluate(studyId, candidateId, {
      evaluations: [{ criterionId: inclusionId, result: 'Atende' }, { criterionId: exclusionId, result: 'Não atende' }],
    }, coordinatorId);
    expect(txQuery.mock.calls[0][1]).toEqual([studyId, researcherId]);
    expect(txQuery.mock.calls.find(([sql]) => sql.includes('INSERT INTO avaliacoes_elegibilidade'))?.[1]?.[2]).toBe(coordinatorId);
  });

  it('rejeita critérios de outro estudo e respostas duplicadas antes de gravar', async () => {
    txQuery
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Em avaliação' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: criteria, rowCount: criteria.length });
    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Atende' },
        { criterionId: '00000000-0000-4000-8000-000000000099', result: 'Atende' },
      ],
    }, researcherId)).rejects.toThrow(BadRequestException);
    expect(txQuery).toHaveBeenCalledTimes(3);

    await expect(service.evaluate(studyId, candidateId, {
      evaluations: [
        { criterionId: inclusionId, result: 'Atende' },
        { criterionId: inclusionId, result: 'Atende' },
      ],
    }, researcherId)).rejects.toThrow(BadRequestException);
  });
});
