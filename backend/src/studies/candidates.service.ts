import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { StudyStatus } from './study.types.js';
import { StudiesService } from './studies.service.js';
import { invalidParticipantAccount } from './candidates.validation.js';
import type {
  Candidate,
  CandidateConsent,
  CandidateConsentStatus,
  CandidateEligibilityAssessment,
  CandidateInclusion,
  CandidateInclusionErrorCode,
  CreateCandidateInput,
  EligibilityCriterionResult,
  EvaluateCandidateInput,
  RegisterCandidateConsentInput,
} from './candidates.types.js';

interface CandidateRow extends QueryResultRow {
  id: string;
  studyId: string;
  id_usuario: string | null;
  name: string;
  email: string | null;
  status: Candidate['status'];
  registeredAt: string;
}

interface CriterionRow extends QueryResultRow {
  id: string;
  type: 'Inclusão' | 'Exclusão';
  description: string;
}

interface EligibilityEvaluationRow extends QueryResultRow {
  id: string;
  criterionId: string;
  criterionType: 'Inclusão' | 'Exclusão';
  criterionDescription: string;
  result: EligibilityCriterionResult;
  observation: string | null;
  evaluatorId: string;
  evaluatedAt: string;
}

interface CandidateConsentRow extends QueryResultRow {
  candidateId: string;
  studyId: string;
  status: CandidateConsentStatus | null;
  termVersion: string | null;
  registeredAt: string | null;
  registrarId: string | null;
  observation: string | null;
}

interface StudyInclusionRow extends QueryResultRow {
  status: StudyStatus;
  participantLimit: number;
  participantsLinked: number;
}

interface CandidateInclusionRow extends QueryResultRow {
  participationId: string;
  candidateId: string;
  includedAt: string;
}

const CANDIDATE_COLUMNS = `
  id_candidato::text AS id,
  id_estudo::text AS "studyId",
  id_usuario::text AS id_usuario,
  nome AS name,
  email AS email,
  status_recrutamento AS status,
  cadastrado_em::text AS "registeredAt"`;

function inclusionRejection(code: CandidateInclusionErrorCode, message: string) {
  return new BadRequestException({ statusCode: 400, message, error: 'Bad Request', code });
}

function assertLinkedCandidate(candidate: { id_usuario: string | null } | undefined): void {
  if (!candidate) throw new NotFoundException('Candidato não encontrado neste estudo.');
  if (!candidate.id_usuario) {
    throw new UnprocessableEntityException({
      codigo: 'CANDIDATO_SEM_VINCULO',
      mensagem: 'Candidato legado sem conta vinculada: permitido somente consultar (D10).',
      campo: 'id_usuario',
    });
  }
}

@Injectable()
export class CandidatesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly studiesService: StudiesService,
  ) {}

  async list(studyId: string, userId: string): Promise<Candidate[]> {
    await this.studiesService.assertCandidateStudyAccess(studyId, userId);
    const { rows } = await this.database.query<CandidateRow>(
      `SELECT ${CANDIDATE_COLUMNS}
       FROM candidatos
       WHERE id_estudo = $1
       ORDER BY cadastrado_em, id_candidato`,
      [studyId],
    );
    return rows;
  }

  async create(
    studyId: string,
    input: CreateCandidateInput,
    userId: string,
  ): Promise<Candidate> {
    const study = await this.studiesService.assertCandidateStudyAccess(studyId, userId, true);
    if (!input || typeof input.id_usuario !== 'string' || !isUUID(input.id_usuario)) {
      throw invalidParticipantAccount();
    }
    try {
      return await this.database.transaction(async (client) => {
        await this.studiesService.assertCoordinatorStudyAccess(
          studyId, userId, [StudyStatus.Recrutamento], 'candidatos', client,
        );
        const locked = await client.query<{ status: StudyStatus }>(
          'SELECT status FROM estudos WHERE id_estudo = $1 AND id_pesquisador = $2 FOR SHARE',
          [studyId, study.researcherId],
        );
        if (!locked.rows[0]) throw new NotFoundException('Estudo não encontrado.');
        if (userId !== study.researcherId && locked.rows[0].status !== StudyStatus.Recrutamento) {
          throw new ForbiddenException('O Coordenador só pode cadastrar candidatos de estudos em recrutamento.');
        }
        if (locked.rows[0].status === StudyStatus.Encerrado) {
          throw new BadRequestException('Não é possível cadastrar candidatos em um estudo encerrado.');
        }
        // FOR SHARE impede inativação, troca de perfil ou exclusão entre validação e INSERT.
        const account = await client.query<{ perfil: string; status: string }>(
          'SELECT perfil, status FROM usuarios WHERE id_usuario = $1 FOR SHARE', [input.id_usuario],
        );
        if (account.rows[0]?.perfil !== 'Participante' || account.rows[0].status !== 'Ativo') {
          throw invalidParticipantAccount();
        }
        const { rows } = await client.query<CandidateRow>(
          `INSERT INTO candidatos (id_estudo, nome, email, id_usuario)
           VALUES ($1, $2, $3, $4)
           RETURNING ${CANDIDATE_COLUMNS}`,
          [studyId, input.name, input.email ?? null, input.id_usuario],
        );
        if (!rows[0]) throw new Error('O banco não retornou o candidato cadastrado.');
        return rows[0];
      });
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string };
      if (pgError.code === '23505' && pgError.constraint === 'candidatos_estudo_usuario_unico') {
        throw new ConflictException('Esta conta já está vinculada a um candidato neste estudo.');
      }
      throw error;
    }
  }

  async registerConsent(
    studyId: string,
    candidateId: string,
    input: RegisterCandidateConsentInput,
    registrarId: string,
  ): Promise<CandidateConsent> {
    const study = await this.studiesService.assertConsentStudyAccess(studyId, registrarId, true);
    this.validateConsent(input);

    return this.database.transaction(async (client) => {
      await this.studiesService.assertCoordinatorStudyAccess(
        studyId, registrarId, [StudyStatus.Recrutamento], 'consentimentos', client,
      );
      const locked = await client.query<{ status: StudyStatus }>(
        'SELECT status FROM estudos WHERE id_estudo = $1 AND id_pesquisador = $2 FOR SHARE',
        [studyId, study.researcherId],
      );
      if (!locked.rows[0]) throw new NotFoundException('Estudo não encontrado.');
      if (locked.rows[0].status === StudyStatus.Encerrado) {
        throw new BadRequestException('Não é possível registrar consentimento em um estudo encerrado.');
      }
      if (registrarId !== study.researcherId && locked.rows[0].status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode registrar consentimentos de estudos em recrutamento.');
      }
      const candidate = await client.query<{ id_usuario: string | null }>(
        'SELECT id_usuario FROM candidatos WHERE id_estudo = $1 AND id_candidato = $2 FOR UPDATE',
        [studyId, candidateId],
      );
      assertLinkedCandidate(candidate.rows[0]);
      const { rows } = await client.query<CandidateConsentRow>(
        `INSERT INTO consentimentos
          (id_candidato, status, versao_termo, id_registrado_por, observacao)
         SELECT c.id_candidato, $3, $4, $5, $6
         FROM candidatos c
         WHERE c.id_estudo = $1 AND c.id_candidato = $2
         RETURNING
           id_candidato::text AS "candidateId",
           $1::text AS "studyId",
           status,
           versao_termo AS "termVersion",
           registrado_em::text AS "registeredAt",
           id_registrado_por::text AS "registrarId",
           observacao AS observation`,
        [studyId, candidateId, input.status, input.termVersion, registrarId, input.observation ?? null],
      );
      if (!rows[0]) throw new NotFoundException('Candidato não encontrado neste estudo.');
      return rows[0];
    });
  }

  async getConsent(
    studyId: string,
    candidateId: string,
    userId: string,
  ): Promise<CandidateConsent> {
    await this.studiesService.assertConsentStudyAccess(studyId, userId);
    const { rows } = await this.database.query<CandidateConsentRow>(
      `SELECT
         c.id_candidato::text AS "candidateId",
         c.id_estudo::text AS "studyId",
         consent.status,
         consent.versao_termo AS "termVersion",
         consent.registrado_em::text AS "registeredAt",
         consent.id_registrado_por::text AS "registrarId",
         consent.observacao AS observation
       FROM candidatos c
       LEFT JOIN LATERAL (
         SELECT status, versao_termo, registrado_em, id_registrado_por, observacao
         FROM consentimentos
         WHERE id_candidato = c.id_candidato
         ORDER BY registrado_em DESC, id_consentimento DESC
         LIMIT 1
       ) consent ON TRUE
       WHERE c.id_estudo = $1 AND c.id_candidato = $2`,
      [studyId, candidateId],
    );
    if (!rows[0]) throw new NotFoundException('Candidato não encontrado neste estudo.');
    return rows[0];
  }

  async include(
    studyId: string,
    candidateId: string,
    userId: string,
  ): Promise<CandidateInclusion> {
    const authorizedStudy = await this.studiesService.assertInclusionStudyAccess(studyId, userId);

    return this.database.transaction(async (client) => {
      await this.studiesService.assertCoordinatorStudyAccess(
        studyId, userId, [StudyStatus.Recrutamento], 'inclusões', client,
      );
      const studyResult = await client.query<StudyInclusionRow>(
        `SELECT
           status,
           limite_participantes AS "participantLimit",
           participantes_vinculados AS "participantsLinked"
         FROM estudos
         WHERE id_estudo = $1 AND id_pesquisador = $2
         FOR UPDATE`,
        [studyId, authorizedStudy.researcherId],
      );
      const study = studyResult.rows[0];
      if (!study) throw new NotFoundException('Estudo não encontrado.');
      if (study.status === StudyStatus.Encerrado) {
        throw new BadRequestException('Não é possível incluir participantes em um estudo encerrado.');
      }
      if (userId !== authorizedStudy.researcherId && study.status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode incluir participantes de estudos em recrutamento.');
      }

      const candidateResult = await client.query<{ status: Candidate['status']; id_usuario: string | null }>(
        `SELECT status_recrutamento AS status, id_usuario
         FROM candidatos
         WHERE id_estudo = $1 AND id_candidato = $2
         FOR UPDATE`,
        [studyId, candidateId],
      );
      const candidateRecord = candidateResult.rows[0];
      if (!candidateRecord) throw new NotFoundException('Candidato não encontrado neste estudo.');
      assertLinkedCandidate(candidateRecord);
      if (candidateRecord.status !== 'Elegível') {
        const code: CandidateInclusionErrorCode = candidateRecord.status === 'Incluído' ? 'CANDIDATE_ALREADY_INCLUDED'
          : candidateRecord.status === 'Inelegível' ? 'CANDIDATE_INELIGIBLE'
            : candidateRecord.status === 'Novo' || candidateRecord.status === 'Em avaliação' ? 'ELIGIBILITY_PENDING'
              : 'INCLUSION_REQUIREMENTS_NOT_MET';
        throw inclusionRejection(code,
          candidateRecord.status === 'Incluído'
            ? 'O candidato já foi incluído neste estudo.'
            : 'Candidato inelegível: avalie e aprove todos os critérios antes da inclusão.',
        );
      }

      const criteriaResult = await client.query<{
        type: 'Inclusão' | 'Exclusão';
        result: EligibilityCriterionResult | null;
      }>(
        `SELECT c.tipo AS type, a.resultado AS result
         FROM criterios_elegibilidade c
         LEFT JOIN avaliacoes_elegibilidade a
           ON a.id_criterio = c.id_criterio AND a.id_candidato = $2
         WHERE c.id_estudo = $1 AND c.ativo = TRUE
         ORDER BY c.id_criterio`,
        [studyId, candidateId],
      );
      const meetsAllCriteria = criteriaResult.rows.length > 0 &&
        criteriaResult.rows.every(({ type, result }) =>
          type === 'Inclusão' ? result === 'Atende' : result === 'Não atende',
        );
      if (!meetsAllCriteria) {
        const failed = criteriaResult.rows.some(({ type, result }) =>
          type === 'Inclusão' ? result === 'Não atende' : result === 'Atende');
        const code = failed ? 'CANDIDATE_INELIGIBLE'
          : criteriaResult.rows.length > 0 ? 'ELIGIBILITY_PENDING' : 'INCLUSION_REQUIREMENTS_NOT_MET';
        throw inclusionRejection(code,
          'Candidato inelegível: todos os critérios ativos devem estar avaliados e atendidos.',
        );
      }

      const consentResult = await client.query<{ status: CandidateConsentStatus }>(
        `SELECT status
         FROM consentimentos
         WHERE id_candidato = $1
         ORDER BY registrado_em DESC, id_consentimento DESC
         LIMIT 1`,
        [candidateId],
      );
      if (consentResult.rows[0]?.status !== 'Registrado') {
        throw inclusionRejection(consentResult.rows[0] ? 'CONSENT_NOT_GRANTED' : 'CONSENT_MISSING',
          'Consentimento ausente ou não concedido: registre o consentimento antes da inclusão.',
        );
      }

      const participationCountResult = await client.query<{ count: number }>(
        `SELECT count(*)::int AS count
         FROM participacoes_estudo p
         JOIN candidatos c ON c.id_candidato = p.id_candidato
         WHERE c.id_estudo = $1`,
        [studyId],
      );
      // Some existing studies have linked participants without participation records.
      const participantsLinked = Math.max(
        Number(study.participantsLinked),
        Number(participationCountResult.rows[0]?.count ?? 0),
      );
      if (participantsLinked >= Number(study.participantLimit)) {
        throw inclusionRejection('STUDY_FULL', 'Limite de vagas atingido: não há vagas disponíveis neste estudo.');
      }

      const participationResult = await client.query<CandidateInclusionRow>(
        `INSERT INTO participacoes_estudo (id_candidato, data_inclusao)
         VALUES ($1, (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date)
         RETURNING
           id_participacao::text AS "participationId",
           id_candidato::text AS "candidateId",
           data_inclusao::text AS "includedAt"`,
        [candidateId],
      );
      const participation = participationResult.rows[0];
      if (!participation) throw new Error('O banco não retornou a participação cadastrada.');

      await client.query(
        `UPDATE candidatos
         SET status_recrutamento = 'Incluído'
         WHERE id_estudo = $1 AND id_candidato = $2`,
        [studyId, candidateId],
      );
      const updatedStudy = await client.query<{ participantLimit: number }>(
        `UPDATE estudos
         SET participantes_vinculados = $3
         WHERE id_estudo = $1 AND id_pesquisador = $2
         RETURNING limite_participantes AS "participantLimit"`,
        [studyId, authorizedStudy.researcherId, participantsLinked + 1],
      );
      if (!updatedStudy.rows[0]) throw new NotFoundException('Estudo não encontrado.');

      return {
        ...participation,
        studyId,
        participationStatus: 'Ativo',
        participantsLinked: participantsLinked + 1,
        participantLimit: Number(updatedStudy.rows[0].participantLimit),
      };
    }, userId);
  }

  async evaluate(
    studyId: string,
    candidateId: string,
    input: EvaluateCandidateInput,
    evaluatorId: string,
  ): Promise<CandidateEligibilityAssessment> {
    const study = await this.studiesService.assertEligibilityStudyAccess(studyId, evaluatorId, true);
    this.validateEvaluations(input);

    return this.database.transaction(async (client) => {
      await this.studiesService.assertCoordinatorStudyAccess(
        studyId, evaluatorId, [StudyStatus.Recrutamento], 'avaliações de elegibilidade', client,
      );
      const studyResult = await client.query<{ status: StudyStatus }>(
        `SELECT status
         FROM estudos
         WHERE id_estudo = $1 AND id_pesquisador = $2
         FOR UPDATE`,
        [studyId, study.researcherId],
      );
      if (!studyResult.rows[0]) throw new NotFoundException('Estudo não encontrado.');
      if (studyResult.rows[0].status === StudyStatus.Encerrado) {
        throw new BadRequestException('Não é possível avaliar candidatos em um estudo encerrado.');
      }
      // Revalida a fase sob o mesmo bloqueio usado pela transição de estado do estudo.
      if (evaluatorId !== study.researcherId && studyResult.rows[0].status !== StudyStatus.Recrutamento) {
        throw new ForbiddenException('O Coordenador só pode avaliar candidatos de estudos em recrutamento.');
      }

      const candidateResult = await client.query<{ status: Candidate['status']; id_usuario: string | null }>(
        `SELECT status_recrutamento AS status, id_usuario
         FROM candidatos
         WHERE id_estudo = $1 AND id_candidato = $2
         FOR UPDATE`,
        [studyId, candidateId],
      );
      if (!candidateResult.rows[0]) {
        throw new NotFoundException('Candidato não encontrado neste estudo.');
      }
      assertLinkedCandidate(candidateResult.rows[0]);
      if (candidateResult.rows[0].status === 'Incluído') {
        throw new BadRequestException('O candidato já foi incluído neste estudo e não pode ser reavaliado.');
      }

      const criteriaResult = await client.query<CriterionRow>(
        `SELECT id_criterio::text AS id, tipo AS type, descricao AS description
         FROM criterios_elegibilidade
         WHERE id_estudo = $1 AND ativo = TRUE
         ORDER BY id_criterio
         FOR SHARE`,
        [studyId],
      );
      const criteriaById = new Map(criteriaResult.rows.map((criterion) => [criterion.id, criterion]));
      if (criteriaById.size === 0) {
        throw new BadRequestException('O estudo não possui critérios ativos para avaliar.');
      }
      if (input.evaluations.length !== criteriaById.size ||
          input.evaluations.some(({ criterionId }) => !criteriaById.has(criterionId))) {
        throw new BadRequestException(
          'Informe exatamente uma avaliação para cada critério ativo do estudo.',
        );
      }

      const resultByCriterion = new Map<string, EligibilityCriterionResult>();
      for (const evaluation of input.evaluations) {
        const criterion = criteriaById.get(evaluation.criterionId);
        if (!criterion) {
          throw new BadRequestException('O critério não pertence a este estudo ou não está ativo.');
        }
        resultByCriterion.set(evaluation.criterionId, evaluation.result);
        await client.query(
          `INSERT INTO avaliacoes_elegibilidade
            (id_candidato, id_criterio, id_avaliador, resultado, observacao)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (id_candidato, id_criterio)
           DO UPDATE SET
             id_avaliador = EXCLUDED.id_avaliador,
             resultado = EXCLUDED.resultado,
             observacao = EXCLUDED.observacao,
             avaliado_em = now()`,
          [
            candidateId,
            evaluation.criterionId,
            evaluatorId,
            evaluation.result,
            evaluation.observation ?? null,
          ],
        );
      }

      const ineligible = criteriaResult.rows.some((criterion) => {
        const result = resultByCriterion.get(criterion.id);
        return criterion.type === 'Inclusão'
          ? result === 'Não atende'
          : result === 'Atende';
      });
      const pending = input.evaluations.some(({ result }) => result === 'Pendente');
      const status: Candidate['status'] = ineligible
        ? 'Inelegível'
        : pending
          ? 'Em avaliação'
          : 'Elegível';

      await client.query(
        `UPDATE candidatos
         SET status_recrutamento = $3
         WHERE id_estudo = $1 AND id_candidato = $2`,
        [studyId, candidateId, status],
      );

      const evaluationsResult = await client.query<EligibilityEvaluationRow>(
        `SELECT
           a.id_avaliacao::text AS id,
           a.id_criterio::text AS "criterionId",
           c.tipo AS "criterionType",
           c.descricao AS "criterionDescription",
           a.resultado AS result,
           a.observacao AS observation,
           a.id_avaliador::text AS "evaluatorId",
           a.avaliado_em::text AS "evaluatedAt"
         FROM avaliacoes_elegibilidade a
         JOIN criterios_elegibilidade c ON c.id_criterio = a.id_criterio
         WHERE a.id_candidato = $1
         ORDER BY c.tipo, c.id_criterio`,
        [candidateId],
      );

      return {
        candidateId,
        studyId,
        status,
        evaluations: evaluationsResult.rows,
      };
    }, evaluatorId);
  }

  async getEligibilityAssessment(
    studyId: string,
    candidateId: string,
    userId: string,
  ): Promise<CandidateEligibilityAssessment> {
    await this.studiesService.assertEligibilityStudyAccess(studyId, userId);
    const candidateResult = await this.database.query<{ status: Candidate['status'] }>(
      `SELECT status_recrutamento AS status
       FROM candidatos
       WHERE id_estudo = $1 AND id_candidato = $2`,
      [studyId, candidateId],
    );
    if (!candidateResult.rows[0]) {
      throw new NotFoundException('Candidato não encontrado neste estudo.');
    }

    const { rows } = await this.database.query<EligibilityEvaluationRow>(
      `SELECT
         a.id_avaliacao::text AS id,
         a.id_criterio::text AS "criterionId",
         c.tipo AS "criterionType",
         c.descricao AS "criterionDescription",
         a.resultado AS result,
         a.observacao AS observation,
         a.id_avaliador::text AS "evaluatorId",
         a.avaliado_em::text AS "evaluatedAt"
       FROM avaliacoes_elegibilidade a
       JOIN criterios_elegibilidade c ON c.id_criterio = a.id_criterio
       WHERE a.id_candidato = $1
       ORDER BY c.tipo, c.id_criterio`,
      [candidateId],
    );
    return {
      candidateId,
      studyId,
      status: candidateResult.rows[0].status,
      evaluations: rows,
    };
  }

  private validateEvaluations(input: EvaluateCandidateInput): void {
    const allowedResults: EligibilityCriterionResult[] = ['Atende', 'Não atende', 'Pendente'];
    if (!input || !Array.isArray(input.evaluations) || input.evaluations.length === 0) {
      throw new BadRequestException('Informe as avaliações dos critérios.');
    }
    const seenCriterionIds = new Set<string>();
    for (const evaluation of input.evaluations) {
      if (!evaluation || typeof evaluation !== 'object' ||
          typeof evaluation.criterionId !== 'string' ||
          !allowedResults.includes(evaluation.result) ||
          (evaluation.observation != null &&
            (typeof evaluation.observation !== 'string' || evaluation.observation.length > 2000))) {
        throw new BadRequestException('Uma ou mais avaliações possuem dados inválidos.');
      }
      if (seenCriterionIds.has(evaluation.criterionId)) {
        throw new BadRequestException('Não informe mais de uma avaliação para o mesmo critério.');
      }
      seenCriterionIds.add(evaluation.criterionId);
    }
  }

  private validateConsent(input: RegisterCandidateConsentInput): void {
    const allowedStatuses: CandidateConsentStatus[] = ['Registrado', 'Recusado', 'Revogado'];
    if (!input || typeof input !== 'object' ||
        !allowedStatuses.includes(input.status) ||
        typeof input.termVersion !== 'string' ||
        input.termVersion.trim().length === 0 ||
        input.termVersion.length > 50 ||
        (input.observation != null &&
          (typeof input.observation !== 'string' || input.observation.length > 2000))) {
      throw new BadRequestException('Informe um estado e uma versão válidos para o termo de consentimento.');
    }
  }
}
