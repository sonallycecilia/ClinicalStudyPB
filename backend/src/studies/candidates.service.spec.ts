import { jest } from '@jest/globals';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { StudiesService } from './studies.service.js';
import { CandidatesService } from './candidates.service.js';
import type { Candidate } from './candidates.types.js';
import { StudyStatus } from './study.types.js';

const studyId = '00000000-0000-4000-8000-000000000003';
const researcherId = '00000000-0000-4000-8000-000000000002';
const candidate: Candidate = {
  id: '00000000-0000-4000-8000-000000000004',
  studyId,
  id_usuario: researcherId,
  name: 'Lucas Martins',
  email: 'lucas@example.test',
  status: 'Em avaliação',
  registeredAt: '2026-11-04T15:00:00.000Z',
};

type QueryMock = jest.Mock<
  (sql: string, values?: unknown[]) => Promise<{ rows: object[]; rowCount: number | null }>
>;
type TransactionClient = { query: QueryMock };
type TransactionOperation = (client: TransactionClient) => Promise<unknown>;

describe('CandidatesService', () => {
  let database: {
    query: QueryMock;
    transaction: jest.Mock<(operation: TransactionOperation) => Promise<unknown>>;
  };
  let transactionClient: TransactionClient;
  let studies: {
    assertCoordinatorStudyAccess: jest.Mock<(id: string, userId: string, statuses: readonly StudyStatus[], label: string, client?: unknown) => Promise<unknown>>;
    assertInclusionStudyAccess: jest.Mock<(id: string, userId: string) => Promise<unknown>>;
    assertConsentStudyAccess: jest.Mock<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>;
    assertCandidateStudyAccess: jest.Mock<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>;
    findById: jest.Mock<(id: string, ownerId: string) => Promise<unknown>>;
    assertStudyCanBeModified: jest.Mock<(id: string, ownerId: string) => Promise<unknown>>;
  };
  let service: CandidatesService;

  beforeEach(() => {
    transactionClient = {
      query: jest.fn<
        (sql: string, values?: unknown[]) => Promise<{ rows: object[]; rowCount: number | null }>
      >(),
    };
    database = {
      query: jest.fn<
        (sql: string, values?: unknown[]) => Promise<{ rows: object[]; rowCount: number | null }>
      >(),
      transaction: jest.fn<(operation: TransactionOperation) => Promise<unknown>>()
        .mockImplementation((operation) => operation(transactionClient)),
    };
    studies = {
      assertCoordinatorStudyAccess: jest.fn<(id: string, userId: string, statuses: readonly StudyStatus[], label: string, client?: unknown) => Promise<unknown>>()
        .mockResolvedValue({ researcherId, status: StudyStatus.Recrutamento }),
      assertInclusionStudyAccess: jest.fn<(id: string, userId: string) => Promise<unknown>>().mockResolvedValue({ researcherId }),
      assertConsentStudyAccess: jest.fn<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>().mockResolvedValue({ researcherId }),
      assertCandidateStudyAccess: jest.fn<(id: string, userId: string, modifying?: boolean) => Promise<unknown>>().mockResolvedValue({ researcherId }),
      findById: jest.fn<(id: string, ownerId: string) => Promise<unknown>>(),
      assertStudyCanBeModified: jest.fn<(id: string, ownerId: string) => Promise<unknown>>(),
    };
    service = new CandidatesService(
      database as unknown as DatabaseService,
      studies as unknown as StudiesService,
    );
  });

  it('cadastra candidato associado ao estudo validado', async () => {
    transactionClient.query
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ perfil: 'Participante', status: 'Ativo' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [candidate], rowCount: 1 });
    await expect(service.create(studyId, {
      id_usuario: researcherId,
      name: candidate.name,
      email: candidate.email,
    }, researcherId)).resolves.toEqual(candidate);
    expect(studies.assertCandidateStudyAccess).toHaveBeenCalledWith(studyId, researcherId, true);
    expect(transactionClient.query.mock.calls[2]?.[1]).toEqual([studyId, candidate.name, candidate.email, researcherId]);
    expect(transactionClient.query.mock.calls[1]?.[0]).toContain('FOR SHARE');
  });

  it('cadastra sem e-mail e lista apenas candidatos do estudo', async () => {
    transactionClient.query
      .mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ perfil: 'Participante', status: 'Ativo' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ ...candidate, email: null }], rowCount: 1 });
    database.query.mockResolvedValueOnce({ rows: [candidate], rowCount: 1 });
    await service.create(studyId, { id_usuario: researcherId, name: candidate.name }, researcherId);
    expect(transactionClient.query.mock.calls[2]?.[1]).toEqual([studyId, candidate.name, null, researcherId]);

    await expect(service.list(studyId, researcherId)).resolves.toEqual([candidate]);
    expect(studies.assertCandidateStudyAccess).toHaveBeenCalledWith(studyId, researcherId);
    expect(database.query.mock.calls[0]?.[1]).toEqual([studyId]);
    expect(database.query.mock.calls[0]?.[0]).toContain('WHERE id_estudo = $1');
  });

  it('não cadastra candidato se o estudo não existe', async () => {
    studies.assertCandidateStudyAccess.mockRejectedValue(new NotFoundException('Estudo não encontrado.'));
    await expect(service.create(studyId, { id_usuario: researcherId, name: candidate.name }, researcherId))
      .rejects.toThrow(NotFoundException);
    expect(database.query).not.toHaveBeenCalled();
  });

  it('registra consentimento simulado e vincula o pesquisador autenticado', async () => {
    const consent = {
      candidateId: candidate.id,
      studyId,
      status: 'Registrado',
      termVersion: 'simulado-v1',
      registeredAt: '2026-11-06T10:00:00.000Z',
      registrarId: researcherId,
      observation: null,
    };
    transactionClient.query.mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [consent], rowCount: 1 });
    await expect(service.registerConsent(studyId, candidate.id, {
      status: 'Registrado',
      termVersion: 'simulado-v1',
    }, researcherId)).resolves.toEqual(consent);
    expect(studies.assertConsentStudyAccess).toHaveBeenCalledWith(studyId, researcherId, true);
    expect(transactionClient.query.mock.calls[2]?.[0]).toContain('FROM candidatos c');
    expect(transactionClient.query.mock.calls[2]?.[1]).toEqual([
      studyId, candidate.id, 'Registrado', 'simulado-v1', researcherId, null,
    ]);
  });

  it('consulta o estado mais recente ou retorna status nulo quando ainda não foi registrado', async () => {
    const consent = {
      candidateId: candidate.id,
      studyId,
      status: 'Recusado',
      termVersion: 'simulado-v1',
      registeredAt: '2026-11-06T10:00:00.000Z',
      registrarId: researcherId,
      observation: 'Não concedido.',
    };
    database.query.mockResolvedValueOnce({ rows: [consent], rowCount: 1 });
    await expect(service.getConsent(studyId, candidate.id, researcherId)).resolves.toEqual(consent);
    expect(studies.assertConsentStudyAccess).toHaveBeenCalledWith(studyId, researcherId);
    expect(database.query.mock.calls[0]?.[0]).toContain('ORDER BY registrado_em DESC, id_consentimento DESC');

    const unrecorded = {
      candidateId: candidate.id,
      studyId,
      status: null,
      termVersion: null,
      registeredAt: null,
      registrarId: null,
      observation: null,
    };
    database.query.mockResolvedValueOnce({ rows: [unrecorded], rowCount: 1 });
    await expect(service.getConsent(studyId, candidate.id, researcherId)).resolves.toEqual(unrecorded);
  });

  it('não registra consentimento para candidato de outro estudo e rejeita dados inválidos', async () => {
    transactionClient.query.mockResolvedValueOnce({ rows: [{ status: StudyStatus.Recrutamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(service.registerConsent(studyId, candidate.id, {
      status: 'Registrado',
      termVersion: 'simulado-v1',
    }, researcherId)).rejects.toThrow(NotFoundException);

    await expect(service.registerConsent(studyId, candidate.id, {
      status: 'Registrado',
      termVersion: '',
    }, researcherId)).rejects.toThrow(BadRequestException);
    expect(transactionClient.query).toHaveBeenCalledTimes(2);
  });

  it('revalida a fase sob bloqueio antes de registrar consentimento como Coordenador', async () => {
    transactionClient.query.mockResolvedValueOnce({ rows: [{ status: StudyStatus.Execucao }], rowCount: 1 });
    await expect(service.registerConsent(studyId, candidate.id, { status: 'Registrado', termVersion: 'v1' }, 'coordinator-id'))
      .rejects.toThrow('só pode registrar consentimentos de estudos em recrutamento');
    expect(transactionClient.query).toHaveBeenCalledTimes(1);
    expect(transactionClient.query.mock.calls[0][0]).toContain('FOR SHARE');
  });

  it('retorna não encontrado ao consultar consentimento de candidato inexistente no estudo', async () => {
    database.query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(service.getConsent(studyId, candidate.id, researcherId)).rejects.toThrow(NotFoundException);
  });

  it.each([researcherId, '00000000-0000-4000-8000-000000000006'])('inclui por usuário autorizado %s usando o proprietário real na transação', async (userId) => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [{ type: 'Inclusão', result: 'Atende' }, { type: 'Exclusão', result: 'Não atende' }],
        rowCount: 2,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Registrado' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ count: 2 }], rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [{
          participationId: '00000000-0000-4000-8000-000000000005',
          candidateId: candidate.id,
          includedAt: '2026-11-06',
        }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ participantLimit: 5 }], rowCount: 1 });

    await expect(service.include(studyId, candidate.id, userId)).resolves.toEqual({
      participationId: '00000000-0000-4000-8000-000000000005',
      candidateId: candidate.id,
      studyId,
      includedAt: '2026-11-06',
      participationStatus: 'Ativo',
      participantsLinked: 3,
      participantLimit: 5,
    });
    expect(studies.assertInclusionStudyAccess).toHaveBeenCalledWith(studyId, userId);
    expect(transactionClient.query.mock.calls[0]?.[1]).toEqual([studyId, researcherId]);
    expect(database.transaction).toHaveBeenCalledTimes(1);
    expect(transactionClient.query.mock.calls[0]?.[0]).toContain('FOR UPDATE');
    expect(transactionClient.query.mock.calls[5]?.[0]).toContain('INSERT INTO participacoes_estudo');
    expect(transactionClient.query.mock.calls[6]?.[0]).toContain("SET status_recrutamento = 'Incluído'");
    expect(transactionClient.query.mock.calls[7]?.[1]).toEqual([studyId, researcherId, 3]);
  });

  it('revalida recrutamento sob bloqueio antes de incluir como Coordenador', async () => {
    transactionClient.query.mockResolvedValueOnce({ rows: [{ status: StudyStatus.Execucao, participantLimit: 5, participantsLinked: 0 }], rowCount: 1 });
    await expect(service.include(studyId, candidate.id, 'coordinator')).rejects.toThrow(ForbiddenException);
    expect(transactionClient.query).toHaveBeenCalledTimes(1);
    expect(transactionClient.query.mock.calls[0]?.[0]).toContain('FOR UPDATE');
  });

  it('não inicia transação de inclusão sem autorização específica do RF11', async () => {
    studies.assertInclusionStudyAccess.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.include(studyId, candidate.id, 'coordinator')).rejects.toThrow(ForbiddenException);
    expect(database.transaction).not.toHaveBeenCalled();
  });

  it('bloqueia inclusão quando o candidato não é elegível', async () => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Inelegível' }], rowCount: 1 });

    await expect(service.include(studyId, candidate.id, researcherId))
      .rejects.toThrow('Candidato inelegível');
    expect(transactionClient.query).toHaveBeenCalledTimes(2);
  });

  it.each([
    [[{ type: 'Inclusão', result: null }], 'ELIGIBILITY_PENDING'],
    [[{ type: 'Exclusão', result: 'Pendente' }], 'ELIGIBILITY_PENDING'],
    [[{ type: 'Inclusão', result: 'Não atende' }], 'CANDIDATE_INELIGIBLE'],
    [[{ type: 'Exclusão', result: 'Atende' }, { type: 'Inclusão', result: null }], 'CANDIDATE_INELIGIBLE'],
    [[], 'INCLUSION_REQUIREMENTS_NOT_MET'],
  ])('identifica a recusa pelos critérios reais %j com código %s', async (rows, code) => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows, rowCount: rows.length });

    await expect(service.include(studyId, candidate.id, researcherId))
      .rejects.toMatchObject({ response: { statusCode: 400, error: 'Bad Request', code, message: 'Candidato inelegível: todos os critérios ativos devem estar avaliados e atendidos.' } });
    expect(transactionClient.query).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['Novo', 'ELIGIBILITY_PENDING'], ['Em avaliação', 'ELIGIBILITY_PENDING'],
    ['Inelegível', 'CANDIDATE_INELIGIBLE'], ['Incluído', 'CANDIDATE_ALREADY_INCLUDED'],
    ['Desistiu', 'INCLUSION_REQUIREMENTS_NOT_MET'],
  ])('identifica status persistido %s sem inferir outro motivo (%s)', async (status, code) => {
    transactionClient.query
      .mockResolvedValueOnce({ rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 0 }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status }], rowCount: 1 });
    await expect(service.include(studyId, candidate.id, researcherId)).rejects.toMatchObject({ response: expect.objectContaining({ code }) });
    expect(transactionClient.query).toHaveBeenCalledTimes(2);
  });

  it('bloqueia inclusão quando não há registro de consentimento', async () => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ type: 'Inclusão', result: 'Atende' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    await expect(service.include(studyId, candidate.id, researcherId))
      .rejects.toThrow('Consentimento ausente ou não concedido');
    expect(transactionClient.query).toHaveBeenCalledTimes(4);
  });

  it('bloqueia inclusão quando o consentimento mais recente foi revogado', async () => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 5, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ type: 'Inclusão', result: 'Atende' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Revogado' }], rowCount: 1 });

    await expect(service.include(studyId, candidate.id, researcherId))
      .rejects.toThrow('Consentimento ausente ou não concedido');
    expect(transactionClient.query).toHaveBeenCalledTimes(4);
  });

  it('bloqueia inclusão quando o limite de vagas foi atingido', async () => {
    transactionClient.query
      .mockResolvedValueOnce({
        rows: [{ status: 'recrutamento', participantLimit: 2, participantsLinked: 2 }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Elegível' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ type: 'Inclusão', result: 'Atende' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id_usuario: researcherId, status: 'Registrado' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ count: 2 }], rowCount: 1 });

    await expect(service.include(studyId, candidate.id, researcherId))
      .rejects.toThrow('Limite de vagas atingido');
    expect(transactionClient.query).toHaveBeenCalledTimes(5);
  });

  it('bloqueia cadastro quando o estudo está encerrado', async () => {
    studies.assertCandidateStudyAccess.mockRejectedValue(new BadRequestException());
    await expect(service.create(studyId, { id_usuario: researcherId, name: candidate.name }, researcherId))
      .rejects.toThrow(BadRequestException);
    expect(database.query).not.toHaveBeenCalled();
  });
});
