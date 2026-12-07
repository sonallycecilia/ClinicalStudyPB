import { jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { StudiesService } from './studies.service.js';
import { VisitsService } from './visits.service.js';
import type { PlannedVisit, UpdatePlannedVisitInput, VisitActivity } from './visits.types.js';
import { StudyStatus } from './study.types.js';

const studyId = '00000000-0000-4000-8000-000000000003';
const visitId = '00000000-0000-4000-8000-000000000004';
const researcherId = '00000000-0000-4000-8000-000000000002';
const visit: PlannedVisit = {
  id: visitId,
  studyId,
  name: 'Consulta inicial',
  order: 1,
  intervalDays: 14,
  description: null,
};
const activity: VisitActivity = {
  id: '00000000-0000-4000-8000-000000000005',
  visitId,
  name: 'Coleta de sinais vitais',
  description: 'Aferir pressão arterial.',
  type: 'Exame',
};
const updatedVisit: PlannedVisit = {
  ...visit,
  name: 'Consulta de retorno',
  order: 2,
  intervalDays: 30,
  description: 'Após a primeira avaliação.',
};

describe('VisitsService', () => {
  let database: {
    query: jest.Mock<
      (sql: string, values?: unknown[]) => Promise<{ rows: object[]; rowCount: number | null }>
    >;
    transaction: jest.Mock<
      (operation: (client: PoolClient) => Promise<unknown>) => Promise<unknown>
    >;
  };
  let studies: {
    findById: jest.Mock<(id: string, ownerId: string) => Promise<unknown>>;
    assertAssignedTeamStudyReadAccess: jest.Mock<(id: string, userId: string) => Promise<unknown>>;
    assertStudyCanBeModified: jest.Mock<(id: string, ownerId: string) => Promise<unknown>>;
  };
  let service: VisitsService;

  beforeEach(() => {
    const query = jest.fn<
        (sql: string, values?: unknown[]) => Promise<{ rows: object[]; rowCount: number | null }>
      >();
    database = {
      query,
      transaction: jest.fn(async (operation: (client: PoolClient) => Promise<unknown>) =>
        operation({ query } as unknown as PoolClient)),
    };
    studies = {
      findById: jest.fn<(id: string, ownerId: string) => Promise<unknown>>(),
      assertAssignedTeamStudyReadAccess: jest.fn<(id: string, userId: string) => Promise<unknown>>()
        .mockResolvedValue({}),
      assertStudyCanBeModified: jest.fn<(id: string, ownerId: string) => Promise<unknown>>()
        .mockResolvedValue({ status: StudyStatus.Planejamento }),
    };
    service = new VisitsService(database as unknown as DatabaseService, studies as unknown as StudiesService);
  });

  it('cadastra uma visita no estudo validado e aplica nulos aos campos opcionais ausentes', async () => {
    database.query.mockResolvedValue({ rows: [visit], rowCount: 1 });
    await expect(service.create(studyId, { name: 'Consulta inicial', order: 1 }, researcherId)).resolves.toEqual(visit);
    expect(studies.assertStudyCanBeModified).toHaveBeenCalledWith(studyId, researcherId);
    expect(database.query.mock.calls[0]?.[1]).toEqual([studyId, 'Consulta inicial', 1, null, null]);
  });

  it('lista as visitas do estudo em ordem e consulta visita somente quando vinculada ao estudo', async () => {
    database.query.mockResolvedValue({ rows: [visit], rowCount: 1 });
    await expect(service.list(studyId, researcherId)).resolves.toEqual([visit]);
    expect(database.query.mock.calls[0]?.[0]).toContain('ORDER BY ordem, id_visita_prevista');

    await expect(service.find(studyId, visitId, researcherId)).resolves.toEqual(visit);
    expect(database.query.mock.calls[1]?.[1]).toEqual([studyId, visitId]);

    database.query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(service.find(studyId, visitId, researcherId)).rejects.toThrow(NotFoundException);
  });

  it('retorna conflito quando a ordem já está cadastrada no estudo', async () => {
    database.query.mockRejectedValue({ code: '23505', constraint: 'visitas_previstas_ordem_unica' });
    await expect(service.create(studyId, { name: 'Consulta inicial', order: 1 }, researcherId))
      .rejects.toThrow(ConflictException);
  });

  it('propaga falhas de persistência que não correspondem à constraint de ordem', async () => {
    const databaseError = { code: '23505', constraint: 'outra_constraint' };
    database.query.mockRejectedValue(databaseError);

    await expect(service.create(studyId, { name: 'Consulta inicial', order: 1 }, researcherId))
      .rejects.toBe(databaseError);
  });

  it('não retorna sucesso se o banco não devolver a visita ou atividade inserida', async () => {
    database.query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(service.create(studyId, { name: 'Consulta inicial', order: 1 }, researcherId))
      .rejects.toThrow('O banco não retornou a visita prevista cadastrada.');

    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId: researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [visit], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: false }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ order: 1 }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(service.createActivity(studyId, visitId, {
      name: 'Coleta de sinais vitais',
      type: 'Exame',
    }, researcherId)).rejects.toThrow('O banco não retornou a atividade cadastrada.');
  });

  it('não tenta cadastrar atividade quando a visita não pertence ao estudo', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    await expect(service.createActivity(studyId, visitId, {
      name: 'Coleta de sinais vitais',
      type: 'Exame',
    }, researcherId)).rejects.toThrow(NotFoundException);
    expect(database.query).toHaveBeenCalledTimes(2);
  });

  it('cadastra e lista atividades apenas dentro da visita do estudo', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [visit], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: false }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ order: 3 }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [activity], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [visit], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [activity], rowCount: 1 });

    await expect(service.createActivity(studyId, visitId, {
      name: 'Coleta de sinais vitais',
      description: 'Aferir pressão arterial.',
      type: 'Exame',
    }, researcherId)).resolves.toEqual(activity);
    expect(database.query.mock.calls[4]?.[1]).toEqual([
      visitId, 3, 'Coleta de sinais vitais', 'Aferir pressão arterial.', 'Exame',
    ]);

    await expect(service.listActivities(studyId, visitId, researcherId)).resolves.toEqual([activity]);
    expect(database.query.mock.calls[6]?.[0]).toContain('ORDER BY ordem, id_atividade');
    expect(database.query.mock.calls[6]?.[1]).toEqual([visitId]);
  });

  it('atualiza parcialmente uma visita sem agendamentos mantendo sua identidade', async () => {
    const input: UpdatePlannedVisitInput = {
      name: updatedVisit.name,
      order: updatedVisit.order,
      intervalDays: updatedVisit.intervalDays,
      description: updatedVisit.description,
    };
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: visitId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: false }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [updatedVisit], rowCount: 1 });

    await expect(service.update(studyId, visitId, input, researcherId)).resolves.toEqual(updatedVisit);
    expect(studies.assertStudyCanBeModified).toHaveBeenCalledWith(studyId, researcherId);
    expect(database.transaction).toHaveBeenCalledTimes(1);
    expect(database.query.mock.calls[1]?.[0]).toContain('FOR UPDATE');
    expect(database.query.mock.calls[2]?.[0]).toContain('FROM visitas');
    expect(database.query.mock.calls[2]?.[0]).not.toMatch(/status/i);
    expect(database.query.mock.calls[3]?.[0]).toContain('UPDATE visitas_previstas');
    expect(database.query.mock.calls[3]?.[1]).toEqual([
      studyId, visitId, true, updatedVisit.name, true, updatedVisit.order,
      true, updatedVisit.intervalDays, true, updatedVisit.description,
    ]);
  });

  it('preserva campos omitidos e permite limpar intervalo e descrição com null', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Execucao }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: visitId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: true }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ ...visit, intervalDays: null, description: null }], rowCount: 1 });

    await service.update(studyId, visitId, {
      intervalDays: null,
      description: null,
    }, researcherId);
    expect(database.query.mock.calls[3]?.[1]).toEqual([
      studyId, visitId, false, null, false, null, true, null, true, null,
    ]);
  });

  it('bloqueia alteração de ordem em qualquer visita já agendada sem atualizar outros campos', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Execucao }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: visitId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: true }], rowCount: 1 });

    await expect(service.update(studyId, visitId, { order: 2 }, researcherId))
      .rejects.toMatchObject({
        status: 422,
        response: { code: 'VISIT_ORDER_LOCKED' },
      });
    expect(database.query).toHaveBeenCalledTimes(3);
  });

  it('rejeita atualização vazia e visita que não pertence ao estudo', async () => {
    await expect(service.update(studyId, visitId, {}, researcherId))
      .rejects.toThrow(UnprocessableEntityException);
    await expect(service.update(studyId, visitId, {
      name: undefined,
      order: undefined,
      intervalDays: undefined,
      description: undefined,
    }, researcherId)).rejects.toThrow(UnprocessableEntityException);
    expect(database.transaction).not.toHaveBeenCalled();

    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    await expect(service.update(studyId, visitId, { name: 'Consulta' }, researcherId))
      .rejects.toThrow(NotFoundException);
    expect(database.query).toHaveBeenCalledTimes(2);
  });

  it('converte duplicidade de ordem da visita atualizada em erro 422', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Planejamento }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: visitId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: false }], rowCount: 1 })
      .mockRejectedValueOnce({ code: '23505', constraint: 'visitas_previstas_ordem_unica' });

    await expect(service.update(studyId, visitId, { order: 2 }, researcherId))
      .rejects.toMatchObject({
        status: 422,
        response: { code: 'VISIT_ORDER_ALREADY_USED' },
      });
  });

  it('bloqueia inclusão de atividade em visita agendada sem inserir registro', async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ researcherId, status: StudyStatus.Execucao }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ id: visitId }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ hasScheduledVisits: true }], rowCount: 1 });

    await expect(service.createActivity(studyId, visitId, {
      name: 'Atividade extra',
      type: 'Exame',
    }, researcherId)).rejects.toMatchObject({
      status: 422,
      response: { code: 'VISIT_ALREADY_SCHEDULED' },
    });
    expect(database.query).toHaveBeenCalledTimes(3);
  });

  it('impede consultar atividades de uma visita que não pertence ao estudo', async () => {
    database.query.mockResolvedValue({ rows: [], rowCount: 0 });
    studies.assertAssignedTeamStudyReadAccess.mockRejectedValue(new NotFoundException());
    await expect(service.listActivities(studyId, visitId, researcherId)).rejects.toThrow(NotFoundException);
  });

  it('impede criar visitas ou atividades em estudos encerrados', async () => {
    studies.assertStudyCanBeModified.mockRejectedValue(new BadRequestException());
    await expect(service.create(studyId, { name: 'Consulta', order: 1 }, researcherId))
      .rejects.toThrow(BadRequestException);
    await expect(service.update(studyId, visitId, { name: 'Consulta' }, researcherId))
      .rejects.toMatchObject({ status: 422, response: { code: 'STUDY_CLOSED' } });
    await expect(service.createActivity(studyId, visitId, { name: 'Atividade', type: 'Exame' }, researcherId))
      .rejects.toMatchObject({ status: 422, response: { code: 'STUDY_CLOSED' } });
    expect(database.query).not.toHaveBeenCalled();
  });
});
