import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { UsersService } from '../users/users.service.js';
import type { PublicUser } from '../users/user.types.js';
import { StudyStatus } from './study.types.js';
import type { Study, StudyInput } from './study.types.js';

interface StudyRow extends QueryResultRow {
  id: string;
  code: string;
  title: string;
  objective: string;
  researcherId: string;
  researcher?: string;
  status: StudyStatus;
  startDate: string | Date;
  endDate: string | Date;
  participantLimit: number;
  participantsLinked: number;
  kind: Study['kind'];
  symbol: Study['symbol'];
}

export interface AdminStudySummary {
  id: string;
  code: string;
  title: string;
  status: StudyStatus;
  coordinator: { id: string; name: string; email: string } | null;
}

interface AdminStudyRow extends Omit<AdminStudySummary, 'coordinator'> {
  coordinatorId: string | null;
  coordinatorName: string | null;
  coordinatorEmail: string | null;
}

const SELECT_STUDY_COLUMNS = `
  e.id_estudo::text AS id,
  e.codigo AS code,
  e.titulo AS title,
  e.objetivo AS objective,
  e.id_pesquisador::text AS "researcherId",
  u.nome AS researcher,
  e.status AS status,
  e.data_inicio::text AS "startDate",
  e.data_fim::text AS "endDate",
  e.limite_participantes AS "participantLimit",
  e.participantes_vinculados AS "participantsLinked",
  e.tipo AS kind,
  e.simbolo AS symbol`;

const RETURNING_STUDY_COLUMNS = `
  id_estudo::text AS id,
  codigo AS code,
  titulo AS title,
  objetivo AS objective,
  id_pesquisador::text AS "researcherId",
  status AS status,
  data_inicio::text AS "startDate",
  data_fim::text AS "endDate",
  limite_participantes AS "participantLimit",
  participantes_vinculados AS "participantsLinked",
  tipo AS kind,
  simbolo AS symbol`;

const FOLLOW_UP_READ_STATUSES = [
  StudyStatus.Recrutamento,
  StudyStatus.Execucao,
  StudyStatus.Encerrado,
];
const FOLLOW_UP_WRITE_STATUSES = [
  StudyStatus.Recrutamento,
  StudyStatus.Execucao,
];

function validISODate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(`${date}T`);
}

function normalizeDate(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function toStudy(row: StudyRow, researcherName = row.researcher ?? ''): Study {
  const startDate = normalizeDate(row.startDate);
  const endDate = normalizeDate(row.endDate);
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    objective: row.objective,
    researcherId: row.researcherId,
    researcher: researcherName,
    startDate,
    endDate,
    participantLimit: Number(row.participantLimit),
    participantsLinked: Number(row.participantsLinked),
    status: row.status,
    kind: row.kind,
    symbol: row.symbol,
  };
}

@Injectable()
export class StudiesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly usersService: UsersService,
  ) {}

  async listForResearcher(researcherId: string): Promise<Study[]> {
    await this.assertResearcher(researcherId);
    const { rows } = await this.database.query<StudyRow>(
      `SELECT ${SELECT_STUDY_COLUMNS}
       FROM estudos e JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       WHERE e.id_pesquisador = $1
       ORDER BY e.data_inicio, e.criado_em, e.id_estudo`,
      [researcherId],
    );
    return rows.map((row) => toStudy(row));
  }

  /**
   * RF01/V1 — visão administrativa: todas as fases, com o Coordenador vigente ou null.
   * Uma única consulta (sem N+1); não expõe protocolo, participantes ou dados clínicos.
   */
  async listForAdministration(): Promise<AdminStudySummary[]> {
    const { rows } = await this.database.query<AdminStudyRow>(
      `SELECT e.id_estudo::text AS id, e.codigo AS code, e.titulo AS title, e.status AS status,
              c.id_usuario::text AS "coordinatorId", c.nome AS "coordinatorName", c.email AS "coordinatorEmail"
       FROM estudos e
       LEFT JOIN estudos_coordenadores ec ON ec.id_estudo = e.id_estudo
       LEFT JOIN usuarios c ON c.id_usuario = ec.id_coordenador
       ORDER BY e.codigo, e.id_estudo`,
    );
    return rows.map(({ coordinatorId, coordinatorName, coordinatorEmail, ...study }) => ({
      ...study,
      coordinator: coordinatorId ? { id: coordinatorId, name: coordinatorName!, email: coordinatorEmail! } : null,
    }));
  }

  async listForUser(userId: string): Promise<Study[]> {
    const user = await this.usersService.findById(userId);
    if (user.status !== 'Ativo') {
      throw new ForbiddenException('A conta precisa estar ativa para consultar estudos.');
    }
    if (user.role === 'Pesquisador') return this.listForResearcher(userId);
    if (user.role !== 'Coordenador') {
      throw new ForbiddenException('Seu perfil não tem permissão para consultar estudos.');
    }
    const { rows } = await this.database.query<StudyRow>(
      `SELECT ${SELECT_STUDY_COLUMNS}
       FROM estudos e
       JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       JOIN estudos_coordenadores ec ON ec.id_estudo = e.id_estudo
       WHERE ec.id_coordenador = $1
         AND EXISTS (
           SELECT 1 FROM usuarios c
           WHERE c.id_usuario = ec.id_coordenador
             AND c.perfil = 'Coordenador' AND c.status = 'Ativo'
         )
       ORDER BY e.data_inicio, e.criado_em, e.id_estudo`,
      [userId],
    );
    return rows.map((row) => toStudy(row));
  }

  async listAvailableForRecruitment(userId: string): Promise<Pick<Study, 'id' | 'title'>[]> {
    // A fase persistida (migration 004) é distinta do status provisório calculado por datas.
    const { rows } = await this.database.query<Pick<Study, 'id' | 'title'>>(
      `SELECT e.id_estudo::text AS id, e.titulo AS title
       FROM estudos e
       JOIN estudos_coordenadores ec ON ec.id_estudo = e.id_estudo
       JOIN usuarios c ON c.id_usuario = ec.id_coordenador
       WHERE e.status = $1 AND ec.id_coordenador = $2
         AND c.perfil = 'Coordenador' AND c.status = 'Ativo'
       ORDER BY e.titulo, e.id_estudo`,
      [StudyStatus.Recrutamento, userId],
    );
    return rows;
  }

  /**
   * Estudos que o Coordenador pode acompanhar (participantes, visitas, retirada).
   * Segue as mesmas fases de assertTeamStudyReadAccess; encerrados são somente leitura.
   */
  async listForFollowUp(userId: string): Promise<Pick<Study, 'id' | 'title' | 'status'>[]> {
    const { rows } = await this.database.query<Pick<Study, 'id' | 'title' | 'status'>>(
      `SELECT e.id_estudo::text AS id, e.titulo AS title, e.status
       FROM estudos e
       JOIN estudos_coordenadores ec ON ec.id_estudo = e.id_estudo
       JOIN usuarios c ON c.id_usuario = ec.id_coordenador
       WHERE e.status = ANY($1::text[]) AND ec.id_coordenador = $2
         AND c.perfil = 'Coordenador' AND c.status = 'Ativo'
       ORDER BY e.titulo, e.id_estudo`,
      [FOLLOW_UP_READ_STATUSES, userId],
    );
    return rows;
  }

  async findForUser(id: string, userId: string): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Pesquisador') return this.findById(id, userId);
    if (user.role !== 'Coordenador' || user.status !== 'Ativo') {
      throw new ForbiddenException('Seu perfil não tem permissão para acessar este estudo.');
    }
    return this.assertCoordinatorStudyAccess(id, userId, Object.values(StudyStatus), 'detalhes do estudo');
  }

  async findById(id: string, researcherId: string): Promise<Study> {
    await this.assertResearcher(researcherId);
    const study = await this.findByIdForOwnerCheck(id);
    if (study.researcherId !== researcherId) {
      throw new ForbiddenException('Você não tem permissão para acessar este estudo.');
    }
    return study;
  }

  async assertTeamStudyReadAccess(
    id: string,
    userId: string,
    resourceLabel = 'participantes',
  ): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.status !== 'Ativo' || !['Pesquisador', 'Coordenador'].includes(user.role)) {
      throw new ForbiddenException('Seu perfil não tem permissão para este recurso.');
    }

    if (user.role === 'Pesquisador') {
      const study = await this.findByIdForOwnerCheck(id);
      if (study.researcherId !== userId) {
        throw new ForbiddenException('Você não tem permissão para acessar este estudo.');
      }
      return study;
    }

    return this.assertCoordinatorStudyAccess(id, userId, FOLLOW_UP_READ_STATUSES, resourceLabel);
  }

  async assertAssignedTeamStudyReadAccess(id: string, userId: string, resourceLabel?: string) {
    return this.assertTeamStudyReadAccess(id, userId, resourceLabel);
  }

  async assertProtocolReadAccess(id: string, userId: string): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Pesquisador') {
      return this.findById(id, userId);
    }
    if (user.role !== 'Coordenador' || user.status !== 'Ativo') {
      throw new ForbiddenException('Seu perfil não tem permissão para este recurso.');
    }
    return this.assertCoordinatorStudyAccess(id, userId, Object.values(StudyStatus), 'protocolo do estudo');
  }

  async assertTeamStudyWriteAccess(
    id: string,
    userId: string,
    client?: PoolClient,
  ): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.status !== 'Ativo' || !['Pesquisador', 'Coordenador'].includes(user.role)) {
      throw new ForbiddenException('Seu perfil não tem permissão para este recurso.');
    }
    if (user.role === 'Coordenador') {
      return this.assertCoordinatorStudyAccess(id, userId, FOLLOW_UP_WRITE_STATUSES, 'alterações operacionais', client);
    }
    const study = await this.findByIdForOwnerCheck(id, client);
    if (study.researcherId !== userId) {
      throw new ForbiddenException('Você não tem permissão para alterar este estudo.');
    }
    if (study.status === StudyStatus.Encerrado) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Não é possível alterar um estudo encerrado.',
        error: 'Bad Request',
        code: 'STUDY_CLOSED',
      });
    }
    return study;
  }

  async assertCoordinatorStudyAccess(
    id: string,
    userId: string,
    allowedStatuses: readonly StudyStatus[],
    resourceLabel: string,
    client?: PoolClient,
  ): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role !== 'Coordenador' || user.status !== 'Ativo') {
      throw new ForbiddenException('Somente Coordenadores ativos podem acessar este recurso.');
    }
    const lock = client ? 'FOR UPDATE OF e FOR SHARE OF ec, c' : '';
    const sql = `SELECT ${SELECT_STUDY_COLUMNS}
       FROM estudos e
       JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       JOIN estudos_coordenadores ec ON ec.id_estudo = e.id_estudo
       JOIN usuarios c ON c.id_usuario = ec.id_coordenador
       WHERE e.id_estudo = $1 AND ec.id_coordenador = $2
         AND c.perfil = 'Coordenador' AND c.status = 'Ativo'
       ${lock}`;
    const { rows } = client
      ? await client.query<StudyRow>(sql, [id, userId])
      : await this.database.query<StudyRow>(sql, [id, userId]);
    const study = rows[0];
    if (!study) {
      await this.findByIdForOwnerCheck(id, client);
      throw new ForbiddenException('Estudo fora do escopo da conta.');
    }
    if (!allowedStatuses.includes(study.status)) {
      throw new ForbiddenException(
        `O Coordenador não pode acessar ${resourceLabel} na fase "${study.status}".`,
      );
    }
    return toStudy(study);
  }

  async assertCandidateStudyAccess(id: string, userId: string, _modifying = false): Promise<Study> {
    return this.assertCoordinatorStudyAccess(id, userId, [StudyStatus.Recrutamento], 'candidatos');
  }

  async assertEligibilityStudyAccess(id: string, userId: string, _modifying = false): Promise<Study> {
    return this.assertCoordinatorStudyAccess(id, userId, [StudyStatus.Recrutamento], 'avaliações de elegibilidade');
  }

  async assertConsentStudyAccess(id: string, userId: string, _modifying = false): Promise<Study> {
    return this.assertCoordinatorStudyAccess(id, userId, [StudyStatus.Recrutamento], 'consentimentos');
  }

  async assertInclusionStudyAccess(id: string, userId: string): Promise<Study> {
    return this.assertCoordinatorStudyAccess(id, userId, [StudyStatus.Recrutamento], 'inclusões');
  }

  async create(input: StudyInput, researcherId: string): Promise<Study> {
    const researcher = await this.assertResearcher(researcherId);
    const data = this.validateInput(input);
    try {
      const { rows } = await this.database.query<StudyRow>(
        `INSERT INTO estudos
          (codigo, titulo, objetivo, id_pesquisador, data_inicio, data_fim,
           limite_participantes, participantes_vinculados, tipo, simbolo)
         VALUES (
           'EST-' || lpad(nextval('estudos_codigo_seq')::text, 3, '0'),
           $1, $2, $3, $4::date, $5::date, $6, $7, 'Estudo observacional', 'activity'
         )
         RETURNING ${RETURNING_STUDY_COLUMNS}`,
        [data.title, data.objective, researcherId, data.startDate, data.endDate,
          data.participantLimit, data.participantsLinked],
      );
      if (!rows[0]) throw new Error('O banco não retornou o estudo cadastrado.');
      return toStudy(rows[0], researcher.name);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Não foi possível gerar um código único para o estudo. Tente novamente.');
      }
      throw error;
    }
  }

  async update(id: string, input: Partial<StudyInput>, researcherId: string): Promise<Study> {
    if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length === 0) {
      throw new BadRequestException('Informe ao menos um campo para alterar.');
    }
    const allowedKeys = new Set(['title', 'objective', 'startDate', 'endDate', 'participantLimit', 'participantsLinked']);
    if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
      throw new BadRequestException('A alteração contém campos não permitidos.');
    }
    const current = await this.assertStudyCanBeModified(id, researcherId);
    const data = this.validateInput({
      title: input.title ?? current.title,
      objective: input.objective ?? current.objective,
      startDate: input.startDate ?? current.startDate,
      endDate: input.endDate ?? current.endDate,
      participantLimit: input.participantLimit ?? current.participantLimit,
      participantsLinked: input.participantsLinked ?? current.participantsLinked,
    });
    const { rows } = await this.database.query<StudyRow>(
      `UPDATE estudos SET titulo = $3, objetivo = $4, data_inicio = $5::date,
        data_fim = $6::date, limite_participantes = $7, participantes_vinculados = $8
       WHERE id_estudo = $1 AND id_pesquisador = $2
       RETURNING ${RETURNING_STUDY_COLUMNS}`,
      [id, researcherId, data.title, data.objective, data.startDate, data.endDate,
        data.participantLimit, data.participantsLinked],
    );
    if (!rows[0]) throw new NotFoundException('Estudo não encontrado.');
    return toStudy(rows[0], current.researcher);
  }

  async transitionStatus(
    id: string,
    nextStatus: StudyStatus,
    researcherId: string,
  ): Promise<Study> {
    if (!Object.values(StudyStatus).includes(nextStatus)) {
      throw new BadRequestException('Estado de estudo desconhecido.');
    }
    const researcher = await this.assertResearcher(researcherId);
    const current = await this.findByIdForOwnerCheck(id);
    if (current.researcherId !== researcherId) {
      throw new ForbiddenException('Você não tem permissão para alterar este estudo.');
    }

    const allowedNextStatus: Partial<Record<StudyStatus, StudyStatus>> = {
      [StudyStatus.Planejamento]: StudyStatus.Recrutamento,
      [StudyStatus.Recrutamento]: StudyStatus.Execucao,
      [StudyStatus.Execucao]: StudyStatus.Encerrado,
    };
    if (allowedNextStatus[current.status] !== nextStatus) {
      throw new BadRequestException(
        `Transição de "${current.status}" para "${nextStatus}" não permitida.`,
      );
    }

    return this.database.transaction(async (client) => {
      const { rows } = await client.query<StudyRow>(
        `UPDATE estudos
         SET status = $4
         WHERE id_estudo = $1 AND id_pesquisador = $2 AND status = $3
         RETURNING ${RETURNING_STUDY_COLUMNS}`,
        [id, researcherId, current.status, nextStatus],
      );
      if (!rows[0]) {
        throw new BadRequestException('O estado do estudo foi alterado por outra solicitação. Tente novamente.');
      }
      return toStudy(rows[0], researcher.name);
    }, researcherId);
  }

  async assertStudyCanBeModified(id: string, researcherId: string): Promise<Study> {
    await this.assertResearcher(researcherId);
    const study = await this.findByIdForOwnerCheck(id);
    if (study.researcherId !== researcherId) {
      throw new ForbiddenException('Você não tem permissão para alterar este estudo.');
    }
    if (study.status === StudyStatus.Encerrado) {
      throw new BadRequestException('Não é possível alterar um estudo encerrado.');
    }
    return study;
  }

  private async findByIdForOwnerCheck(id: string, client?: PoolClient): Promise<Study> {
    const sql = `SELECT ${SELECT_STUDY_COLUMNS}
       FROM estudos e JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       WHERE e.id_estudo = $1`;
    const { rows } = client
      ? await client.query<StudyRow>(sql, [id])
      : await this.database.query<StudyRow>(sql, [id]);
    if (!rows[0]) throw new NotFoundException('Estudo não encontrado.');
    return toStudy(rows[0]);
  }

  private async assertResearcher(researcherId: string): Promise<PublicUser> {
    const user = await this.usersService.findById(researcherId);
    if (user.role !== 'Pesquisador' || user.status !== 'Ativo') {
      throw new ForbiddenException('Apenas pesquisadores ativos podem gerenciar seus estudos.');
    }
    return user;
  }

  private validateInput(input: StudyInput): StudyInput {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException('Informe os dados do estudo.');
    }
    if (typeof input.title !== 'string' || input.title.trim().length < 3) {
      throw new BadRequestException('O título deve ter pelo menos 3 caracteres.');
    }
    if (typeof input.objective !== 'string' || input.objective.trim().length < 8) {
      throw new BadRequestException('O objetivo deve ter pelo menos 8 caracteres.');
    }
    if (!validISODate(input.startDate) || !validISODate(input.endDate)) {
      throw new BadRequestException('Informe datas válidas no formato AAAA-MM-DD.');
    }
    if (input.endDate < input.startDate) {
      throw new BadRequestException('A data de término deve ser igual ou posterior à data de início.');
    }
    if (!Number.isInteger(input.participantLimit) || input.participantLimit < 1) {
      throw new BadRequestException('O limite de participantes deve ser pelo menos 1.');
    }
    if (!Number.isInteger(input.participantsLinked) || input.participantsLinked < 0) {
      throw new BadRequestException('Informe uma quantidade válida de participantes vinculados.');
    }
    if (input.participantsLinked > input.participantLimit) {
      throw new BadRequestException('Os participantes vinculados não podem ultrapassar o limite definido.');
    }
    return {
      title: input.title.trim(), objective: input.objective.trim(),
      startDate: input.startDate, endDate: input.endDate,
      participantLimit: input.participantLimit,
      participantsLinked: input.participantsLinked,
    };
  }
}
