import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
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

  async listAvailableForRecruitment(): Promise<Pick<Study, 'id' | 'title'>[]> {
    // A fase persistida (migration 004) é distinta do status provisório calculado por datas.
    const { rows } = await this.database.query<Pick<Study, 'id' | 'title'>>(
      `SELECT id_estudo::text AS id, titulo AS title
       FROM estudos WHERE status = $1
       ORDER BY titulo, id_estudo`,
      ['recrutamento'],
    );
    return rows;
  }

  /**
   * Estudos que o Coordenador pode acompanhar (participantes, visitas, retirada).
   * Segue as mesmas fases de assertTeamStudyReadAccess; encerrados são somente leitura.
   */
  async listForFollowUp(): Promise<Pick<Study, 'id' | 'title' | 'status'>[]> {
    const { rows } = await this.database.query<Pick<Study, 'id' | 'title' | 'status'>>(
      `SELECT id_estudo::text AS id, titulo AS title, status
       FROM estudos WHERE status = ANY($1::text[])
       ORDER BY titulo, id_estudo`,
      [[StudyStatus.Recrutamento, StudyStatus.Execucao, StudyStatus.Encerrado]],
    );
    return rows;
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

    const study = await this.findByIdForOwnerCheck(id);
    if (user.role === 'Pesquisador') {
      if (study.researcherId !== userId) {
        throw new ForbiddenException('Você não tem permissão para acessar este estudo.');
      }
      return study;
    }

    if (![StudyStatus.Recrutamento, StudyStatus.Execucao, StudyStatus.Encerrado].includes(study.status)) {
      throw new ForbiddenException(
        `O Coordenador só pode consultar ${resourceLabel} de estudos em recrutamento, execução ou encerrados.`,
      );
    }
    return study;
  }

  async assertAssignedTeamStudyReadAccess(id: string, userId: string, resourceLabel?: string) {
    const study = await this.assertTeamStudyReadAccess(id, userId, resourceLabel);
    const { rows: [authorized] } = await this.database.query(
      `SELECT 1 FROM usuarios u JOIN estudos e ON e.id_estudo = $1
       WHERE u.id_usuario = $2 AND u.status = 'Ativo' AND (
         (u.perfil = 'Pesquisador' AND e.id_pesquisador = u.id_usuario)
         OR (u.perfil = 'Coordenador' AND EXISTS (
           SELECT 1 FROM estudos_coordenadores ec
           WHERE ec.id_estudo = e.id_estudo AND ec.id_coordenador = u.id_usuario
         ))
       )`,
      [id, userId],
    );
    if (!authorized) throw new ForbiddenException('Estudo fora do escopo da conta.');
    return study;
  }

  async assertTeamStudyWriteAccess(id: string, userId: string): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.status !== 'Ativo' || !['Pesquisador', 'Coordenador'].includes(user.role)) {
      throw new ForbiddenException('Seu perfil não tem permissão para este recurso.');
    }

    const study = await this.findByIdForOwnerCheck(id);
    if (user.role === 'Pesquisador') {
      if (study.researcherId !== userId) {
        throw new ForbiddenException('Você não tem permissão para alterar este estudo.');
      }
    } else if (study.status !== StudyStatus.Recrutamento && study.status !== StudyStatus.Execucao) {
      if (study.status !== StudyStatus.Encerrado) {
        throw new ForbiddenException(
          'O Coordenador só pode alterar estudos em recrutamento ou execução.',
        );
      }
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

  /** Exclusivo do RF08: Coordenadores ativos acessam todos os estudos em recrutamento.
   * Não existe vínculo individual Coordenador–estudo no modelo atual.
   * As demais operações continuam usando as verificações de propriedade existentes.
   */
  async assertCandidateStudyAccess(id: string, userId: string, modifying = false): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Coordenador' && user.status === 'Ativo') {
      const study = await this.findByIdForOwnerCheck(id);
      if (study.status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode cadastrar e consultar candidatos de estudos em recrutamento.');
      }
      return study;
    }
    // Reutiliza a regra de pesquisador ativo/proprietário e o bloqueio de alteração após encerramento.
    return modifying ? this.assertStudyCanBeModified(id, userId) : this.findById(id, userId);
  }

  /** RF09 aprovado: somente leitura de critérios e consulta/registro de avaliações.
   * Não utilizar para edição de critérios, consentimento ou inclusão.
   */
  async assertEligibilityStudyAccess(id: string, userId: string, modifying = false): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Coordenador' && user.status === 'Ativo') {
      const study = await this.findByIdForOwnerCheck(id);
      if (study.status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode consultar critérios e avaliar candidatos de estudos em recrutamento.');
      }
      return study;
    }
    return modifying ? this.assertStudyCanBeModified(id, userId) : this.findById(id, userId);
  }

  /** Exclusivo do RF10 aprovado: consulta e registro do consentimento simulado. */
  async assertConsentStudyAccess(id: string, userId: string, modifying = false): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Coordenador' && user.status === 'Ativo') {
      const study = await this.findByIdForOwnerCheck(id);
      if (study.status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode consultar e registrar consentimentos de estudos em recrutamento.');
      }
      return study;
    }
    return modifying ? this.assertStudyCanBeModified(id, userId) : this.findById(id, userId);
  }

  /** Exclusivo do RF11 aprovado: inclusão de participantes em recrutamento. */
  async assertInclusionStudyAccess(id: string, userId: string): Promise<Study> {
    const user = await this.usersService.findById(userId);
    if (user.role === 'Coordenador' && user.status === 'Ativo') {
      const study = await this.findByIdForOwnerCheck(id);
      if (study.status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode incluir participantes de estudos em recrutamento.');
      }
      return study;
    }
    return this.assertStudyCanBeModified(id, userId);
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

  private async findByIdForOwnerCheck(id: string): Promise<Study> {
    const { rows } = await this.database.query<StudyRow>(
      `SELECT ${SELECT_STUDY_COLUMNS}
       FROM estudos e JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       WHERE e.id_estudo = $1`,
      [id],
    );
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
