import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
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
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AccessTokenGuard } from '../auth/access-token.guard.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import {
  AcceptParticipantConsentRequestDto,
  ParticipantConsentQueryDto,
  ParticipantConsentResponseDto,
  ParticipantConsentTermResponseDto,
  ParticipantConsentConflictResponseDto,
  ApiErrorResponseDto,
} from '../swagger/api.models.js';
import { ParticipantConsentsService } from './participant-consents.service.js';

@Controller('me/consents')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('Participante')
@ApiTags('Aceite do participante')
@ApiBearerAuth('bearer')
@ApiUnauthorizedResponse({
  description: 'Sessão ausente, inválida, expirada ou conta inativa.',
  type: ApiErrorResponseDto,
})
@ApiForbiddenResponse({
  description: 'Perfil sem permissão ou estudo sem inclusão vinculada à conta.',
  type: ApiErrorResponseDto,
})
export class ParticipantConsentsController {
  constructor(private readonly consents: ParticipantConsentsService) {}

  @Get()
  @ApiOperation({
    summary:
      'Consultar o termo vigente e o aceite do próprio participante (S3C-BE-05)',
  })
  @ApiOkResponse({ type: ParticipantConsentTermResponseDto })
  @ApiBadRequestResponse({
    description: 'Estudo ausente, UUID inválido ou query não permitida.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  )
  get(
    @Query() query: ParticipantConsentQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.consents.get(query.estudo_id, request.user!.sub);
  }

  @Post()
  @ApiOperation({
    summary:
      'Aceitar o termo de acesso Mobile por conta, estudo e versão; reenvio idempotente',
  })
  @ApiBody({ type: AcceptParticipantConsentRequestDto })
  @ApiCreatedResponse({
    description: 'Primeiro aceite; instante atribuído pelo servidor.',
    type: ParticipantConsentResponseDto,
  })
  @ApiOkResponse({
    description: 'Reenvio; preserva o registro e o instante originais.',
    type: ParticipantConsentResponseDto,
  })
  @ApiConflictResponse({
    description:
      'Versão desatualizada; resposta informa versão e texto vigentes.',
    type: ParticipantConsentConflictResponseDto,
  })
  @ApiUnprocessableEntityResponse({
    description:
      'Versão ausente ou inválida, estudo inválido ou campo não permitido.',
    type: ApiErrorResponseDto,
  })
  @UsePipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
    }),
  )
  async accept(
    @Body() body: AcceptParticipantConsentRequestDto,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.consents.accept(
      body.estudo_id,
      body.versao,
      request.user!.sub,
    );
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return result.consent;
  }
}
