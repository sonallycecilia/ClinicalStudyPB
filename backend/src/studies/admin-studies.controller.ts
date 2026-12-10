import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { AdminStudySummaryResponseDto, ApiErrorResponseDto } from '../swagger/api.models.js';
import { StudiesService } from './studies.service.js';

/** RF01/V1 — consultas exclusivas do Administrador, sem dados clínicos ou de participantes. */
@Controller('admin/studies')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('Administrador')
@ApiTags('Administração de estudos')
@ApiBearerAuth('bearer')
@ApiInternalServerErrorResponse({ description: 'Erro interno inesperado ao acessar ou persistir dados.', type: ApiErrorResponseDto })
export class AdminStudiesController {
  constructor(private readonly studiesService: StudiesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os estudos com o Coordenador vigente (gestão de vínculos)' })
  @ApiOkResponse({
    description: 'Estudos de todas as fases ordenados por código: id, código, título, fase e Coordenador vigente ou null. Não paginado.',
    type: AdminStudySummaryResponseDto,
    isArray: true,
  })
  @ApiUnauthorizedResponse({ description: 'Token ausente, inválido ou expirado.', type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Somente Administradores ativos podem listar os estudos.', type: ApiErrorResponseDto })
  list() {
    return this.studiesService.listForAdministration();
  }
}
