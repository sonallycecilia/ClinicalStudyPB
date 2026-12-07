import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { StudyStatus } from './study.types.js';
import type {
  ParticipantStudy,
  ParticipantVisit,
  ListMyVisitsQuery,
} from './participant-self-service.types.js';
import type {
  ParticipationStatus,
  ScheduledVisitStatus,
} from './participant-visits.types.js';

import type { WithdrawalRequestResponseDto } from './withdrawal-request.dto.js';

interface ParticipantStudyRow extends QueryResultRow {
  participationId: string;
  participationStatus: ParticipationStatus;
  includedAt: string;
  withdrawnAt: string | null;
  withdrawalReason: string | null;
  withdrawalRequest: WithdrawalRequestResponseDto | null;
  studyId: string;
  studyCode: string;
  studyTitle: string;
  studyObjective: string;
  studyStartDate: string;
  studyEndDate: string;
  studyStatus: StudyStatus;
  researcherName: string;
}

interface ParticipantVisitRow extends QueryResultRow {
  id: string;
  participationId: string;
  studyId: string;
  studyTitle: string;
  plannedVisitName: string;
  plannedVisitOrder: number;
  scheduledAt: Date | string;
  status: ScheduledVisitStatus;
  realizedAt: Date | string | null;
  scheduledDate: string;
  confirmedAt: Date | null;
  latestRescheduleRequest: ParticipantVisit['latestRescheduleRequest'];
}

interface VisitActionRow extends QueryResultRow {
  status: ScheduledVisitStatus;
  scheduledAt: Date;
}

interface VisitParticipationRow extends QueryResultRow {
  id: string;
  status: ParticipationStatus;
}

interface VisitRequestRow extends QueryResultRow {
  id: string;
  visitId: string;
  status: 'Aceita' | 'Pendente';
  requestedAt: Date;
  reason: string | null;
  suggestedAt: Date | null;
}

const visitRequestFields = `id_solicitacao AS id,
  id_visita AS "visitId", status, solicitada_em AS "requestedAt",
  justificativa AS reason, data_sugerida AS "suggestedAt"`;

@Injectable()
export class ParticipantSelfServiceClock {
  now(): Date {
    return new Date();
  }
}

function toISOString(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

@Injectable()
export class ParticipantSelfService {
  constructor(
    private readonly database: DatabaseService,
    private readonly clock: ParticipantSelfServiceClock,
  ) {}

  async requestWithdrawal(
    participationId: string,
    userId: string,
    reason: string | null,
  ) {
    return this.database.transaction(async (client) => {
      const {
        rows: [participation],
      } = await client.query(
        `SELECT p.status, e.status AS study_status
         FROM participacoes_estudo p
         JOIN candidatos c ON c.id_candidato = p.id_candidato
         JOIN estudos e ON e.id_estudo = c.id_estudo
         WHERE p.id_participacao = $1 AND c.id_usuario = $2
         FOR UPDATE OF p FOR SHARE OF e, c`,
        [participationId, userId],
      );
      if (!participation)
        throw new NotFoundException('Participação não encontrada.');
      if (
        participation.status !== 'Ativo' ||
        participation.study_status === 'encerrado'
      ) {
        throw new ConflictException(
          'Participação indisponível para retirada voluntária.',
        );
      }
      const find = async () => {
        const {
          rows: [entry],
        } = await client.query<WithdrawalRequestResponseDto>(
          'SELECT * FROM pedidos_retirada_api WHERE "participationId" = $1',
          [participationId],
        );
        return entry;
      };
      const existing = await find();
      if (existing) {
        if (existing.reason !== reason)
          throw new ConflictException('Já existe um pedido pendente.');
        return { created: false, request: existing };
      }
      await client.query(
        'INSERT INTO solicitacoes_retirada (id_participacao, motivo) VALUES ($1, $2)',
        [participationId, reason],
      );
      return { created: true, request: (await find())! };
    });
  }

  async submitVisitRequest(
    visitId: string,
    userId: string,
    reschedule?: {
      reason: string;
      suggestedAt?: string;
      suggestedDate?: string;
    },
  ) {
    return this.database.transaction(async (client) => {
      // A retirada e as alterações de situação bloqueiam a participação primeiro.
      const {
        rows: [participation],
      } = await client.query<VisitParticipationRow>(
        `SELECT p.id_participacao AS id, p.status
         FROM participacoes_estudo p
         JOIN candidatos c ON c.id_candidato = p.id_candidato
         JOIN visitas v ON v.id_participacao = p.id_participacao
         JOIN visitas_previstas pv ON pv.id_visita_prevista = v.id_visita_prevista
                                  AND pv.id_estudo = c.id_estudo
         WHERE v.id_visita = $1 AND c.id_usuario = $2
         FOR UPDATE OF p, c`,
        [visitId, userId],
      );
      if (!participation) throw new NotFoundException('Visita não encontrada.');

      const {
        rows: [visit],
      } = await client.query<VisitActionRow>(
        `SELECT status, data_agendada AS "scheduledAt"
         FROM visitas
         WHERE id_visita = $1 AND id_participacao = $2
         FOR UPDATE`,
        [visitId, participation.id],
      );
      if (!visit) throw new NotFoundException('Visita não encontrada.');

      const now = this.clock.now();
      if (
        participation.status !== 'Ativo' ||
        visit.status !== 'Agendada' ||
        visit.scheduledAt <= now
      ) {
        throw new ConflictException(
          'A ação exige uma visita futura agendada de uma participação ativa.',
        );
      }

      const {
        rows: [dates],
      } = await client.query<{
        scheduledDate: string;
        suggestedAt: Date | null;
      }>(
        `SELECT ($1::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date::text AS "scheduledDate",
          CASE WHEN $2::date IS NOT NULL THEN
            ($2::date + ($1::timestamptz AT TIME ZONE 'America/Sao_Paulo')::time)
              AT TIME ZONE 'America/Sao_Paulo'
          ELSE $3::timestamptz END AS "suggestedAt"`,
        [
          visit.scheduledAt,
          reschedule?.suggestedDate ?? null,
          reschedule?.suggestedAt ?? null,
        ],
      );
      const { scheduledDate, suggestedAt } = dates!;
      if (
        reschedule?.suggestedDate === scheduledDate ||
        suggestedAt?.getTime() === visit.scheduledAt.getTime()
      ) {
        throw new BadRequestException('Informe uma data diferente da vigente.');
      }
      if (suggestedAt && !(suggestedAt > now)) {
        throw new BadRequestException('A data sugerida deve ser futura.');
      }

      const type = reschedule ? 'Reagendamento' : 'Confirmação';
      const status = reschedule ? 'Pendente' : 'Aceita';
      const {
        rows: [existing],
      } = await client.query<VisitRequestRow>(
        `SELECT ${visitRequestFields}
         FROM solicitacoes_visita
         WHERE id_visita = $1 AND id_usuario = $2 AND tipo = $3 AND status = $4
         ORDER BY solicitada_em, id_solicitacao
         LIMIT 1`,
        [visitId, userId, type, status],
      );
      if (existing) {
        if (
          reschedule &&
          (existing.reason !== reschedule.reason ||
            existing.suggestedAt?.getTime() !== suggestedAt?.getTime())
        ) {
          throw new ConflictException(
            'Já existe um pedido de reagendamento pendente para esta visita.',
          );
        }
        return {
          request: existing,
          created: false,
          scheduledDate,
          visitStatus: visit.status,
        };
      }

      const {
        rows: [created],
      } = await client.query<VisitRequestRow>(
        `INSERT INTO solicitacoes_visita
           (id_visita, id_usuario, tipo, status, justificativa, data_sugerida)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${visitRequestFields}`,
        [
          visitId,
          userId,
          type,
          status,
          reschedule?.reason ?? null,
          suggestedAt,
        ],
      );
      return {
        request: created!,
        created: true,
        scheduledDate,
        visitStatus: visit.status,
      };
    });
  }

  async listStudies(userId: string): Promise<ParticipantStudy[]> {
    const { rows } = await this.database.query<ParticipantStudyRow>(
      `SELECT
         p.id_participacao::text AS "participationId",
         p.status AS "participationStatus",
         p.data_inclusao::text AS "includedAt",
         p.data_retirada::text AS "withdrawnAt", p.motivo_retirada AS "withdrawalReason",
         (SELECT to_jsonb(w) FROM pedidos_retirada_api w
          WHERE w."participationId" = p.id_participacao) AS "withdrawalRequest",
         e.id_estudo::text AS "studyId",
         e.codigo AS "studyCode",
         e.titulo AS "studyTitle",
         e.objetivo AS "studyObjective",
         e.data_inicio::text AS "studyStartDate",
         e.data_fim::text AS "studyEndDate",
         e.status AS "studyStatus",
         u.nome AS "researcherName"
       FROM candidatos c
       JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
       JOIN estudos e ON e.id_estudo = c.id_estudo
       JOIN usuarios u ON u.id_usuario = e.id_pesquisador
       WHERE c.id_usuario = $1
       ORDER BY p.data_inclusao DESC, p.id_participacao DESC`,
      [userId],
    );

    return rows.map((row) => ({
      participationId: row.participationId,
      participationStatus: row.participationStatus,
      includedAt: row.includedAt,
      withdrawnAt: row.withdrawnAt,
      withdrawalReason: row.withdrawalReason,
      withdrawalRequest: row.withdrawalRequest,
      study: {
        id: row.studyId,
        code: row.studyCode,
        title: row.studyTitle,
        objective: row.studyObjective,
        startDate: row.studyStartDate,
        endDate: row.studyEndDate,
        status: row.studyStatus,
        researcher: row.researcherName,
      },
    }));
  }

  async listVisits(
    query: ListMyVisitsQuery,
    userId: string,
  ): Promise<ParticipantVisit[]> {
    if (query.studyId) {
      const participation = await this.database.query(
        `SELECT 1
         FROM candidatos c
         JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
         WHERE c.id_usuario = $1 AND c.id_estudo = $2
         LIMIT 1`,
        [userId, query.studyId],
      );
      if (!participation.rowCount) {
        throw new NotFoundException(
          'Estudo não encontrado entre as suas participações.',
        );
      }
    }

    const scopeCondition =
      query.scope === 'upcoming'
        ? `v.status = 'Agendada' AND v.data_agendada > $2::timestamptz`
        : `v.status IN ('Realizada', 'Ausente', 'Cancelada')`;
    const order =
      query.scope === 'upcoming'
        ? 'v.data_agendada ASC, v.id_visita ASC'
        : 'v.data_agendada DESC, v.id_visita DESC';
    const values: unknown[] = [userId];
    if (query.scope === 'upcoming') values.push(this.clock.now());
    const studyIdParameter = `$${values.length + 1}`;
    values.push(query.studyId ?? null);
    const { rows } = await this.database.query<ParticipantVisitRow>(
      `SELECT
         v.id_visita::text AS id,
         p.id_participacao::text AS "participationId",
         s.id_estudo::text AS "studyId",
         s.titulo AS "studyTitle",
         pv.nome AS "plannedVisitName",
         pv.ordem AS "plannedVisitOrder",
         v.data_agendada AS "scheduledAt",
         v.status,
         v.data_realizacao AS "realizedAt",
         (v.data_agendada AT TIME ZONE 'America/Sao_Paulo')::date::text AS "scheduledDate",
         (SELECT min(r.solicitada_em) FROM solicitacoes_visita r
          WHERE r.id_visita = v.id_visita AND r.id_usuario = $1
            AND r.tipo = 'Confirmação' AND r.status = 'Aceita') AS "confirmedAt",
         (SELECT jsonb_build_object('requestId', r.id_solicitacao, 'requestStatus', r.status,
                  'suggestedDate', (r.data_sugerida AT TIME ZONE 'America/Sao_Paulo')::date)
          FROM solicitacoes_visita r WHERE r.id_visita = v.id_visita AND r.id_usuario = $1
            AND r.tipo = 'Reagendamento'
          ORDER BY r.solicitada_em DESC, r.id_solicitacao DESC LIMIT 1) AS "latestRescheduleRequest"
       FROM visitas v
       JOIN participacoes_estudo p ON p.id_participacao = v.id_participacao
       JOIN candidatos c ON c.id_candidato = p.id_candidato
       JOIN estudos s ON s.id_estudo = c.id_estudo
       JOIN visitas_previstas pv
         ON pv.id_visita_prevista = v.id_visita_prevista
        AND pv.id_estudo = s.id_estudo
       WHERE c.id_usuario = $1
         AND (${studyIdParameter}::uuid IS NULL OR c.id_estudo = ${studyIdParameter})
         AND ${scopeCondition}
       ORDER BY ${order}`,
      values,
    );

    return rows.map((row) => ({
      id: row.id,
      participationId: row.participationId,
      studyId: row.studyId,
      studyTitle: row.studyTitle,
      plannedVisitName: row.plannedVisitName,
      plannedVisitOrder: row.plannedVisitOrder,
      scheduledAt: toISOString(row.scheduledAt)!,
      status: row.status,
      realizedAt: toISOString(row.realizedAt),
      scheduledDate: row.scheduledDate,
      attendanceConfirmed: row.confirmedAt !== null,
      confirmedAt: toISOString(row.confirmedAt),
      latestRescheduleRequest: row.latestRescheduleRequest,
    }));
  }
}
