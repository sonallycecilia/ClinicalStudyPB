import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { StudiesService } from './studies.service.js';
import type { StudyInput } from './study.types.js';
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
} from '@nestjs/swagger';
import {
  ApiErrorResponseDto,
  StudyInputRequestDto,
  StudyStatusRequestDto,
  StudyResponseDto,
  UpdateStudyRequestDto,
} from '../swagger/api.models.js';

@Controller('studies')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('Pesquisador')
@ApiTags('Estudos clínicos')
@ApiBearerAuth('bearer')
@ApiInternalServerErrorResponse({ description: 'Erro interno inesperado ao acessar ou persistir dados.', type: ApiErrorResponseDto })
export class StudiesController {
  constructor(private readonly studiesService: StudiesService) {}

  @Get()
  @Roles('Pesquisador', 'Coordenador')
  @ApiOperation({ summary: 'Listar estudos próprios ou vinculados ao usuário autenticado' })
  @ApiOkResponse({ description: 'Estudos próprios do Pesquisador ou vinculados ao Coordenador autenticado.', type: StudyResponseDto, isArray: true })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Perfil sem permissão ou conta inativa.', type: ApiErrorResponseDto })
  list(@Req() request: AuthenticatedRequest) {
    return this.studiesService.listForUser(request.user!.sub);
  }

  @Get('disponiveis-recrutamento')
  @Roles('Coordenador')
  @ApiOperation({ summary: 'Listar estudos vinculados em recrutamento para RF08–RF11' })
  @ApiOkResponse({ description: 'Somente estudos vinculados a Coordenador ativo em fase Recrutamento.', schema: {
    type: 'array', items: { type: 'object', properties: {
      id: { type: 'string', format: 'uuid' }, title: { type: 'string' },
    } },
  } })
  @ApiUnauthorizedResponse({ description: 'Sessão ausente ou inválida.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Consulta restrita ao Coordenador.', type: ApiErrorResponseDto })
  listAvailableForRecruitment(@Req() request: AuthenticatedRequest) {
    return this.studiesService.listAvailableForRecruitment(request.user!.sub);
  }

  @Get('acompanhamento')
  @Roles('Coordenador')
  @ApiOperation({ summary: 'Listar estudos vinculados para acompanhamento conforme a fase V4' })
  @ApiOkResponse({ description: 'Estudos em recrutamento, execução ou encerrados. Encerrados são somente leitura; planejamento não é listado.', schema: {
    type: 'array', items: { type: 'object', properties: {
      id: { type: 'string', format: 'uuid' }, title: { type: 'string' },
      status: { type: 'string', enum: ['recrutamento', 'execução', 'encerrado'] },
    } },
  } })
  @ApiUnauthorizedResponse({ description: 'Sessão ausente ou inválida.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Consulta restrita ao Coordenador.', type: ApiErrorResponseDto })
  listForFollowUp(@Req() request: AuthenticatedRequest) {
    return this.studiesService.listForFollowUp(request.user!.sub);
  }

  @Get(':id')
  @Roles('Pesquisador', 'Coordenador')
  @ApiOperation({ summary: 'Consultar um estudo próprio ou vinculado, em qualquer fase' })
  @ApiParam({ name: 'id', description: 'UUID do estudo.', format: 'uuid', example: 'e34e7889-4221-4a63-9f15-5e4d60c5955b' })
  @ApiOkResponse({ description: 'Estudo próprio do Pesquisador ou vinculado ao Coordenador autenticado.', type: StudyResponseDto })
  @ApiBadRequestResponse({ description: 'O parâmetro id não é um UUID válido.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'O perfil não tem permissão ou o estudo não está vinculado ao Coordenador.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  findById(@Param('id', new ParseUUIDPipe()) id: string, @Req() request: AuthenticatedRequest) {
    return this.studiesService.findForUser(id, request.user!.sub);
  }

  @Post()
  @ApiOperation({ summary: 'Cadastrar um estudo para o pesquisador autenticado' })
  @ApiBody({ type: StudyInputRequestDto, description: 'O proprietário é obtido da sessão; researcherId não é aceito como campo de entrada.' })
  @ApiCreatedResponse({ description: 'Estudo criado com código e responsável gerados pela API.', type: StudyResponseDto })
  @ApiBadRequestResponse({ description: 'Dados ausentes ou inválidos conforme as validações do endpoint.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente pesquisadores ativos podem cadastrar estudos.', type: ApiErrorResponseDto })
  @ApiConflictResponse({ description: 'Não foi possível gerar um código único para o estudo.', type: ApiErrorResponseDto })
  create(@Body() input: StudyInput, @Req() request: AuthenticatedRequest) {
    return this.studiesService.create(input, request.user!.sub);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar parcialmente um estudo próprio' })
  @ApiParam({ name: 'id', description: 'UUID do estudo.', format: 'uuid', example: 'e34e7889-4221-4a63-9f15-5e4d60c5955b' })
  @ApiBody({ type: UpdateStudyRequestDto, description: 'Informe pelo menos um campo permitido. Campos omitidos permanecem inalterados.' })
  @ApiOkResponse({ description: 'Estudo atualizado.', type: StudyResponseDto })
  @ApiBadRequestResponse({ description: 'UUID inválido, corpo vazio, campo não permitido ou valores inválidos.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'O perfil não é Pesquisador ou o estudo pertence a outro pesquisador.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() input: Partial<StudyInput>, @Req() request: AuthenticatedRequest) {
    return this.studiesService.update(id, input, request.user!.sub);
  }

  @Patch(':id/status')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
  @ApiOperation({ summary: 'Avançar o estado de um estudo próprio' })
  @ApiParam({ name: 'id', description: 'UUID do estudo.', format: 'uuid' })
  @ApiBody({ type: StudyStatusRequestDto })
  @ApiOkResponse({ description: 'Estado do estudo atualizado.', type: StudyResponseDto })
  @ApiBadRequestResponse({ description: 'Estado desconhecido, transição inválida ou estudo encerrado.', type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'O perfil não é Pesquisador ou o estudo pertence a outro pesquisador.', type: ApiErrorResponseDto })
  @ApiNotFoundResponse({ description: 'Estudo não encontrado.', type: ApiErrorResponseDto })
  transitionStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: StudyStatusRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.studiesService.transitionStatus(id, input.status, request.user!.sub);
  }
}
