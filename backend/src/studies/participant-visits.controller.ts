import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  ApiErrorResponseDto,
  CreateScheduledVisitRequestDto,
  ListParticipantsQueryDto,
  ListScheduledVisitsQueryDto,
  ParticipantResponseDto,
  ParticipantHistoryResponseDto,
  RegisterAssessmentResultRequestDto,
  HistoricalAssessmentResultResponseDto,
  HistoricalScheduledVisitResponseDto,
  ScheduledVisitResultsResponseDto,
  AssessmentResultResponseDto,
  ScheduledVisitResponseDto,
  RegisterWithdrawalRequestDto,
  UpdateScheduledVisitStatusRequestDto,
  StudyCoordinatorResponseDto,
} from '../swagger/api.models.js';
import { ParticipantVisitsService } from './participant-visits.service.js';

import {
  WITHDRAWAL_REQUEST_STATUSES,
  WithdrawalRequestResponseDto,
} from './withdrawal-request.dto.js';

import {
  StudyIndicatorsResponseDto,
  StudyReportResponseDto,
} from './study-indicators.dto.js';

import {
  RescheduleDecisionDto,
  RescheduleVisitResponseDto,
} from './participant-visit-request.dto.js';

const queryValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

const bodyValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Controle otimista (RF01/V1): `none` = sem vínculo esperado; ausente = sem verificação (compatibilidade). */
const EXPECTED_COORDINATOR_QUERY = {
  name: 'expectedCoordinatorId',
  required: false,
  description: 'Vínculo que o cliente considera vigente: UUID do Coordenador ou "none" para ausência de vínculo. Se divergir do vínculo vigente, a API responde 409 sem alterar dados. Omitido, não há verificação.',
  schema: { type: 'string', example: 'none' },
};

export function parseExpectedCoordinator(value?: string): string | null | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim();
  if (normalized.toLowerCase() === 'none') return null;
  if (UUID_PATTERN.test(normalized)) return normalized.toLowerCase();
  throw new BadRequestException('expectedCoordinatorId deve ser um UUID ou "none".');
}

@Controller('studies/:studyId')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('Pesquisador', 'Coordenador')
@ApiTags('Participantes e visitas agendadas')
@ApiBearerAuth('bearer')
@ApiInternalServerErrorResponse({
  description: 'Erro interno inesperado ao acessar ou persistir dados.',
  type: ApiErrorResponseDto,
})
export class ParticipantVisitsController {
  constructor(
    private readonly participantVisitsService: ParticipantVisitsService,
  ) {}

  @Get('coordinators')
  @Roles('Administrador')
  @ApiOperation({ summary: 'Consultar o Coordenador vinculado a um estudo' })
  @ApiOkResponse({
    description: 'Retorna o Coordenador atual ou null quando o estudo não tem vínculo.',
    type: StudyCoordinatorResponseDto,
  })
  @ApiBadRequestResponse({ description: 'O parâmetro studyId não é um UUID válido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sessão ausente, inválida ou expirada.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente Administradores podem consultar vínculos.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  getStudyCoordinator(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
  ) {
    return this.participantVisitsService.getStudyCoordinator(studyId);
  }

  @Put('coordinators/:coordinatorId')
  @Roles('Administrador')
  @ApiOperation({ summary: 'Atribuir ou substituir o Coordenador de um estudo' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'coordinatorId', description: 'UUID do Coordenador ativo.', format: 'uuid' })
  @ApiQuery(EXPECTED_COORDINATOR_QUERY)
  @ApiOkResponse({ description: 'Vínculo atribuído ou substituído atomicamente.', type: StudyCoordinatorResponseDto })
  @ApiBadRequestResponse({ description: 'ID ou expectedCoordinatorId inválido, perfil diferente de Coordenador ou conta inativa.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sessão ausente, inválida ou expirada.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente Administradores podem gerenciar vínculos.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({
    description: 'Estudo ou conta não encontrada.',
    type: ApiErrorResponseDto,
  })
  @ApiConflictResponse({
    description: 'Outra alteração do vínculo está em andamento, o vínculo vigente difere de expectedCoordinatorId ou existem dados legados ambíguos.',
    type: ApiErrorResponseDto,
  })
  assignCoordinator(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('coordinatorId', new ParseUUIDPipe()) coordinatorId: string,
    @Req() request: AuthenticatedRequest,
    @Query('expectedCoordinatorId') expectedCoordinatorId?: string,
  ) {
    return this.participantVisitsService.assignCoordinator(
      studyId,
      coordinatorId,
      request.user!.sub,
      parseExpectedCoordinator(expectedCoordinatorId),
    );
  }

  @Delete('coordinators')
  @Roles('Administrador')
  @ApiOperation({ summary: 'Remover o vínculo de Coordenador de um estudo' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiQuery(EXPECTED_COORDINATOR_QUERY)
  @ApiOkResponse({
    description: 'Vínculo removido; os registros históricos do estudo são preservados.',
    type: StudyCoordinatorResponseDto,
  })
  @ApiBadRequestResponse({ description: 'studyId ou expectedCoordinatorId inválido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sessão ausente, inválida ou expirada.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente Administradores podem remover vínculos.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  @ApiConflictResponse({
    description: 'Outra alteração do vínculo está em andamento, o vínculo vigente difere de expectedCoordinatorId ou existem dados legados ambíguos.',
    type: ApiErrorResponseDto,
  })
  removeStudyCoordinator(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Req() request: AuthenticatedRequest,
    @Query('expectedCoordinatorId') expectedCoordinatorId?: string,
  ) {
    return this.participantVisitsService.removeStudyCoordinator(
      studyId,
      request.user!.sub,
      parseExpectedCoordinator(expectedCoordinatorId),
    );
  }

  @Get('report')
  @ApiOperation({
    summary: 'Consultar relatório de acompanhamento por estudo (RF22)',
  })
  @ApiOkResponse({ type: StudyReportResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({ description: 'Estudo fora do escopo da conta.' })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.' })
  getStudyReport(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.getStudyReport(
      studyId,
      request.user!.sub,
    );
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Consultar os seis indicadores do estudo (RF21)' })
  @ApiOkResponse({ type: StudyIndicatorsResponseDto })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estudo fora do escopo.',
  })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.' })
  getStudyIndicators(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.getStudyIndicators(
      studyId,
      request.user!.sub,
    );
  }

  @Get('reschedule-requests')
  @Roles('Coordenador')
  @ApiOperation({
    summary: 'Listar pedidos de reagendamento do estudo (RF19)',
    description:
      'Exige Coordenador ativo vinculado ao estudo. Consulta pedidos em recrutamento, execução ou encerrado (somente leitura), conforme V4.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['Pendente', 'Aceita', 'Recusada', 'Cancelada'],
  })
  @ApiOkResponse({
    description: 'Pedidos do estudo em ordem determinística; lista vazia quando não houver resultados.',
    type: RescheduleVisitResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Filtro ou identificador inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({ description: 'Perfil, vínculo ou fase sem permissão.' })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.' })
  listRescheduleRequests(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Query('status') status: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.listRescheduleRequests(
      studyId,
      request.user!.sub,
      status,
    );
  }

  @Patch('reschedule-requests/:requestId')
  @Roles('Coordenador')
  @UsePipes(bodyValidationPipe)
  @ApiOperation({
    summary: 'Decidir um reagendamento do estudo (RF19)',
    description:
      'Exige Coordenador ativo vinculado ao estudo em recrutamento ou execução. Aceita Aceita ou Recusada, idempotentemente para a mesma decisão; decisões encerradas não podem ser invertidas.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'requestId', description: 'UUID do pedido.', format: 'uuid' })
  @ApiOkResponse({
    description: 'Decisão persistida e estado atualizado da visita.',
    type: RescheduleVisitResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Corpo ou identificador inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({ description: 'Perfil, vínculo ou fase sem permissão.' })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado no estudo.' })
  @ApiConflictResponse({
    description: 'Pedido encerrado ou visita indisponível.',
  })
  decideReschedule(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: RescheduleDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.decideReschedule(
      studyId,
      requestId,
      request.user!.sub,
      input.status,
    );
  }

  @Put('withdrawal-requests/:requestId/completion')
  @Roles('Coordenador')
  @ApiOperation({
    summary: 'Efetivar pedido de retirada voluntária (RF20)',
    description:
      'Exige Coordenador ativo vinculado ao estudo em recrutamento ou execução. Reutiliza RF16 na mesma transação; reenvio devolve o resultado original.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'requestId', description: 'UUID do pedido.', format: 'uuid' })
  @ApiOkResponse({
    description: 'Retirada efetivada uma única vez; participação passa a Retirado. Se a equipe já registrou a retirada direta (RF16), devolve o pedido no estado final Encerrada por retirada direta, sem nova retirada.',
    type: WithdrawalRequestResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Identificador inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({
    description: 'Coordenador sem acesso de escrita ao estudo.',
  })
  @ApiNotFoundResponse({ description: 'Pedido não encontrado no estudo.' })
  @ApiConflictResponse({ description: 'Participação indisponível.' })
  completeWithdrawal(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.completeWithdrawal(
      studyId,
      requestId,
      request.user!.sub,
    );
  }

  @Get('withdrawal-requests')
  @Roles('Coordenador')
  @ApiQuery({ name: 'status', required: false, enum: WITHDRAWAL_REQUEST_STATUSES })
  @ApiOperation({
    summary: 'Listar pedidos de retirada voluntária do estudo (RF20)',
    description:
      'Exige Coordenador ativo vinculado ao estudo em recrutamento, execução ou encerrado (somente leitura). O filtro aceita Pendente, Efetivada ou Encerrada por retirada direta e, por padrão, retorna pedidos pendentes.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiOkResponse({
    description: 'Pedidos em ordem determinística; lista vazia quando não houver resultados.',
    type: WithdrawalRequestResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Filtro ou identificador inválido.' })
  @ApiUnauthorizedResponse({ description: 'Sessão inválida.' })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estudo fora do escopo.',
  })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.' })
  listWithdrawalRequests(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Query('status') status: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.listWithdrawalRequests(
      studyId,
      request.user!.sub,
      status,
    );
  }

  @Get('participants')
  @ApiOperation({ summary: 'Listar participantes incluídos no estudo' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['Ativo', 'Retirado', 'Concluído'],
  })
  @ApiOkResponse({
    description: 'Participações vinculadas ao estudo.',
    type: ParticipantResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({
    description: 'Estudo ou filtro inválido.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estudo fora do escopo de acesso.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Estudo não encontrado.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(queryValidationPipe)
  listParticipants(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Query() query: ListParticipantsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.listParticipants(
      studyId,
      query,
      request.user!.sub,
    );
  }

  @Get('participants/:participationId/history')
  @ApiOperation({
    summary: 'Consultar histórico de visitas e avaliações do participante',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({
    name: 'participationId',
    description: 'UUID da participação no estudo.',
    format: 'uuid',
  })
  @ApiExtraModels(
    ParticipantHistoryResponseDto,
    HistoricalScheduledVisitResponseDto,
    HistoricalAssessmentResultResponseDto,
  )
  @ApiOkResponse({
    description:
      'Histórico cronológico da participação. Participações sem visitas retornam visits vazio; visitas sem avaliações retornam results vazio.',
    content: {
      'application/json': {
        schema: { $ref: getSchemaPath(ParticipantHistoryResponseDto) },
        examples: {
          withVisits: {
            summary: 'Histórico com visita e resultado',
            value: {
              participant: {
                participationId: '3f6c9a12-8b4d-4e21-9c37-1a2b3c4d5e6f',
                candidateId: '9d2e7f40-1c3b-4a5d-8e6f-7a8b9c0d1e2f',
                studyId: 'e34e7889-4221-4a63-9f15-5e4d60c5955b',
                name: 'Bianca Oliveira',
                participationStatus: 'Ativo',
                includedAt: '2026-11-06',
                withdrawnAt: null,
                withdrawalReason: null,
              },
              visits: [
                {
                  id: 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f',
                  studyId: 'e34e7889-4221-4a63-9f15-5e4d60c5955b',
                  participationId: '3f6c9a12-8b4d-4e21-9c37-1a2b3c4d5e6f',
                  participantName: 'Bianca Oliveira',
                  plannedVisitId: '5a7b9c1d-2e3f-4a5b-8c6d-7e8f9a0b1c2d',
                  plannedVisitName: 'Consulta inicial',
                  plannedVisitOrder: 1,
                  scheduledAt: '2026-11-24T12:00:00.000Z',
                  status: 'Realizada',
                  realizedAt: '2026-11-24T12:40:00.000Z',
                  observation: 'Compareceu no horário.',
                  createdAt: '2026-11-16T13:20:41.512Z',
                  results: [
                    {
                      id: '0f1e2d3c-4b5a-4968-8776-655443322110',
                      scheduledVisitId: 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f',
                      activityId: '6e5d4c3b-2a19-4f8e-9d7c-6b5a4f3e2d1c',
                      activityName: 'Coleta de sinais vitais',
                      activityType: 'Exame',
                      value: '120/80',
                      unit: 'mmHg',
                      observation: 'Valor fictício para fins acadêmicos.',
                      registeredAt: '2026-11-24T13:05:10.200Z',
                      registrarId: '2c4e6a8b-1d3f-4b5d-9e7f-1a3c5e7b9d2f',
                    },
                  ],
                },
              ],
            },
          },
          empty: {
            summary: 'Histórico sem visitas',
            value: {
              participant: {
                participationId: '3f6c9a12-8b4d-4e21-9c37-1a2b3c4d5e6f',
                candidateId: '9d2e7f40-1c3b-4a5d-8e6f-7a8b9c0d1e2f',
                studyId: 'e34e7889-4221-4a63-9f15-5e4d60c5955b',
                name: 'Bianca Oliveira',
                participationStatus: 'Ativo',
                includedAt: '2026-11-06',
                withdrawnAt: null,
                withdrawalReason: null,
              },
              visits: [],
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse({
    description: 'UUID inválido.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description:
      'Perfil sem permissão, Pesquisador não proprietário ou Coordenador em estado não permitido.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Estudo ou participação não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  getParticipantHistory(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('participationId', new ParseUUIDPipe()) participationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.getParticipantHistory(
      studyId,
      participationId,
      request.user!.sub,
    );
  }

  @Post('scheduled-visits')
  @ApiOperation({ summary: 'Agendar visita para uma participação ativa' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiBody({ type: CreateScheduledVisitRequestDto })
  @ApiCreatedResponse({
    description: 'Visita agendada.',
    type: ScheduledVisitResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Corpo inválido ou regra de agendamento violada.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estado do estudo não permitido.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description:
      'Estudo, participação ou visita prevista não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  @ApiConflictResponse({
    description:
      'Visita prevista já agendada ou realizada para a participação.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(bodyValidationPipe)
  createScheduledVisit(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Body() input: CreateScheduledVisitRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.createScheduledVisit(
      studyId,
      input,
      request.user!.sub,
    );
  }

  @Post('participants/:participationId/withdrawal')
  @ApiOperation({
    summary: 'Registrar a retirada de um participante do estudo',
    description:
      'Pesquisador proprietário ativo ou Coordenador ativo em estudo em recrutamento/execução. Altera somente a participação para Retirado; visitas, resultados e demais registros são preservados.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({
    name: 'participationId',
    description: 'UUID da participação no estudo.',
    format: 'uuid',
  })
  @ApiBody({ type: RegisterWithdrawalRequestDto })
  @ApiCreatedResponse({
    description: 'Participação atualizada para Retirado.',
    type: ParticipantResponseDto,
  })
  @ApiBadRequestResponse({
    description:
      'Corpo inválido, participação inativa, data de retirada inválida ou estudo encerrado.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description:
      'Perfil sem permissão, Pesquisador não proprietário ou Coordenador em estado não permitido.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description:
      'Estudo não encontrado ou participação não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(bodyValidationPipe)
  registerParticipantWithdrawal(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('participationId', new ParseUUIDPipe()) participationId: string,
    @Body() input: RegisterWithdrawalRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.registerParticipantWithdrawal(
      studyId,
      participationId,
      input,
      request.user!.sub,
    );
  }

  @Get('scheduled-visits')
  @ApiOperation({ summary: 'Listar visitas agendadas do estudo' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiQuery({ name: 'participationId', required: false, format: 'uuid' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['Agendada', 'Realizada', 'Ausente', 'Cancelada'],
  })
  @ApiQuery({ name: 'from', required: false, type: String, format: 'date' })
  @ApiQuery({ name: 'to', required: false, type: String, format: 'date' })
  @ApiOkResponse({
    description: 'Visitas agendadas em ordem cronológica.',
    type: ScheduledVisitResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({
    description: 'UUID, filtro ou período inválido.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estudo fora do escopo de acesso.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Estudo ou participação não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(queryValidationPipe)
  listScheduledVisits(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Query() query: ListScheduledVisitsQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.listScheduledVisits(
      studyId,
      query,
      request.user!.sub,
    );
  }

  @Patch('scheduled-visits/:scheduledVisitId/status')
  @ApiOperation({ summary: 'Atualizar a situação da visita agendada' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({
    name: 'scheduledVisitId',
    description: 'UUID da visita agendada.',
    format: 'uuid',
  })
  @ApiBody({ type: UpdateScheduledVisitStatusRequestDto })
  @ApiOkResponse({
    description: 'Situação da visita atualizada.',
    type: ScheduledVisitResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Corpo ou regra de atualização inválidos.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Perfil sem permissão ou estado do estudo não permitido.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Visita agendada não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(bodyValidationPipe)
  updateScheduledVisitStatus(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('scheduledVisitId', new ParseUUIDPipe()) scheduledVisitId: string,
    @Body() input: UpdateScheduledVisitStatusRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.updateScheduledVisitStatus(
      studyId,
      scheduledVisitId,
      input,
      request.user!.sub,
    );
  }

  @Get('scheduled-visits/:scheduledVisitId/results')
  @ApiOperation({
    summary: 'Consultar atividades e resultados de uma visita agendada',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({
    name: 'scheduledVisitId',
    description: 'UUID da visita agendada.',
    format: 'uuid',
  })
  @ApiOkResponse({
    description:
      'Atividades da visita prevista e seus resultados, se registrados.',
    type: ScheduledVisitResultsResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'UUID inválido.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description:
      'Perfil sem permissão ou Coordenador em estado de estudo não permitido.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Visita agendada não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  getScheduledVisitResults(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('scheduledVisitId', new ParseUUIDPipe()) scheduledVisitId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.getScheduledVisitResults(
      studyId,
      scheduledVisitId,
      request.user!.sub,
    );
  }

  @Post('scheduled-visits/:scheduledVisitId/results')
  @Roles('Pesquisador')
  @ApiOperation({ summary: 'Registrar resultado fictício de uma atividade' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({
    name: 'scheduledVisitId',
    description: 'UUID da visita agendada.',
    format: 'uuid',
  })
  @ApiBody({ type: RegisterAssessmentResultRequestDto })
  @ApiCreatedResponse({
    description: 'Resultado fictício registrado.',
    type: AssessmentResultResponseDto,
  })
  @ApiBadRequestResponse({
    description:
      'Corpo inválido, visita não realizada, atividade incompatível ou estudo encerrado.',
    type: ApiErrorResponseDto,
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido ou expirado.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({
    description:
      'Somente Pesquisador proprietário ativo pode registrar resultados.',
    type: ApiErrorResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Visita agendada não encontrada neste estudo.',
    type: ApiErrorResponseDto,
  })
  @ApiConflictResponse({
    description: 'Já existe resultado para a atividade nesta visita.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(bodyValidationPipe)
  registerAssessmentResult(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('scheduledVisitId', new ParseUUIDPipe()) scheduledVisitId: string,
    @Body() input: RegisterAssessmentResultRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.participantVisitsService.registerAssessmentResult(
      studyId,
      scheduledVisitId,
      input,
      request.user!.sub,
    );
  }
}
