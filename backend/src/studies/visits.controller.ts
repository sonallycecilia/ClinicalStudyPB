import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Req,
  UnprocessableEntityException,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiConflictResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  ApiErrorResponseDto,
  CreatePlannedVisitRequestDto,
  CreateVisitActivityRequestDto,
  UpdatePlannedVisitRequestDto,
  PlannedVisitResponseDto,
  VisitActivityResponseDto,
} from '../swagger/api.models.js';
import { VisitsService } from './visits.service.js';

const visitBodyValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

const unprocessableBodyValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  exceptionFactory: (errors) => new UnprocessableEntityException({
    statusCode: 422,
    message: errors.flatMap((error) => Object.values(error.constraints ?? {})),
    error: 'Unprocessable Entity',
  }),
});

@Controller('studies/:studyId/visits')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('Pesquisador', 'Coordenador')
@ApiTags('Visitas previstas')
@ApiBearerAuth('bearer')
@ApiInternalServerErrorResponse({ description: 'Erro interno inesperado ao acessar ou persistir dados.', type: ApiErrorResponseDto })
export class VisitsController {
  constructor(private readonly visitsService: VisitsService) {}

  @Get()
  @ApiOperation({ summary: 'Consultar visitas previstas do estudo próprio ou vinculado, em qualquer fase' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiOkResponse({ description: 'Visitas previstas em ordem de execução.', type: PlannedVisitResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'O parâmetro studyId não é um UUID válido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Perfil sem permissão ou estudo fora do escopo de acesso.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  list(@Param('studyId', new ParseUUIDPipe()) studyId: string, @Req() request: AuthenticatedRequest) {
    return this.visitsService.list(studyId, request.user!.sub);
  }

  @Get(':visitId')
  @ApiOperation({ summary: 'Consultar uma visita prevista do estudo próprio ou vinculado, em qualquer fase' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'visitId', description: 'UUID da visita prevista.', format: 'uuid' })
  @ApiOkResponse({ description: 'Visita prevista vinculada ao estudo.', type: PlannedVisitResponseDto })
  @ApiBadRequestResponse({ description: 'Um dos parâmetros não é um UUID válido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Exige Pesquisador proprietário ou Coordenador ativo vinculado ao estudo.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo ou visita prevista não encontrada neste estudo.', type: ApiErrorResponseDto })
  find(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('visitId', new ParseUUIDPipe()) visitId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.visitsService.find(studyId, visitId, request.user!.sub);
  }

  @Post()
  @Roles('Pesquisador')
  @ApiOperation({ summary: 'Cadastrar uma visita prevista em estudo próprio' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiBody({ type: CreatePlannedVisitRequestDto })
  @ApiCreatedResponse({ description: 'Visita prevista cadastrada.', type: PlannedVisitResponseDto })
  @ApiBadRequestResponse({ description: 'Estudo inválido ou dados obrigatórios ausentes ou inválidos.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente o pesquisador proprietário pode cadastrar visitas.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  @ApiConflictResponse({ description: 'Já existe uma visita com essa ordem neste estudo.', type: ApiErrorResponseDto })
  @UsePipes(visitBodyValidationPipe)
  create(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Body() input: CreatePlannedVisitRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.visitsService.create(studyId, input, request.user!.sub);
  }

  @Patch(':visitId')
  @Roles('Pesquisador')
  @ApiOperation({
    summary: 'Editar uma visita prevista do estudo',
    description:
      'Atualização parcial com pelo menos um campo. Em visita com agendamentos de qualquer situação, somente nome, intervalo e descrição podem ser alterados (D09).',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'visitId', description: 'UUID da visita prevista.', format: 'uuid' })
  @ApiBody({ type: UpdatePlannedVisitRequestDto })
  @ApiOkResponse({ description: 'Visita prevista atualizada.', type: PlannedVisitResponseDto })
  @ApiBadRequestResponse({ description: 'Parâmetros studyId ou visitId inválidos.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente o pesquisador ativo responsável pelo estudo pode editar visitas.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo ou visita prevista não encontrada neste estudo.', type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ description: 'Corpo inválido ou vazio, estudo encerrado, ordem já utilizada ou alteração de ordem bloqueada por agendamentos.', type: ApiErrorResponseDto })
  @UsePipes(unprocessableBodyValidationPipe)
  update(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('visitId', new ParseUUIDPipe()) visitId: string,
    @Body() input: UpdatePlannedVisitRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.visitsService.update(studyId, visitId, input, request.user!.sub);
  }

  @Get(':visitId/activities')
  @ApiOperation({ summary: 'Listar atividades de uma visita prevista do estudo' })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'visitId', description: 'UUID da visita prevista.', format: 'uuid' })
  @ApiOkResponse({ description: 'Atividades vinculadas à visita.', type: VisitActivityResponseDto, isArray: true })
  @ApiBadRequestResponse({ description: 'Um dos parâmetros não é um UUID válido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Perfil sem permissão ou estudo fora do escopo de acesso.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo ou visita prevista não encontrada neste estudo.', type: ApiErrorResponseDto })
  listActivities(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('visitId', new ParseUUIDPipe()) visitId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.visitsService.listActivities(studyId, visitId, request.user!.sub);
  }

  @Post(':visitId/activities')
  @Roles('Pesquisador')
  @ApiOperation({
    summary: 'Cadastrar uma atividade em uma visita prevista',
    description: 'Permitido somente em visitas sem agendamentos. As atividades anteriores são preservadas.',
  })
  @ApiParam({ name: 'studyId', description: 'UUID do estudo.', format: 'uuid' })
  @ApiParam({ name: 'visitId', description: 'UUID da visita prevista.', format: 'uuid' })
  @ApiBody({ type: CreateVisitActivityRequestDto })
  @ApiCreatedResponse({ description: 'Atividade cadastrada.', type: VisitActivityResponseDto })
  @ApiBadRequestResponse({ description: 'Parâmetros studyId ou visitId inválidos.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente o pesquisador proprietário pode cadastrar atividades.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo ou visita prevista não encontrada neste estudo.', type: ApiErrorResponseDto })
  @ApiUnprocessableEntityResponse({ description: 'Dados inválidos, estudo encerrado ou visita prevista já agendada.', type: ApiErrorResponseDto })
  @UsePipes(unprocessableBodyValidationPipe)
  createActivity(
    @Param('studyId', new ParseUUIDPipe()) studyId: string,
    @Param('visitId', new ParseUUIDPipe()) visitId: string,
    @Body() input: CreateVisitActivityRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.visitsService.createActivity(studyId, visitId, input, request.user!.sub);
  }
}
