import { Transform } from 'class-transformer';
import { ValidateIf, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Estados do pedido de retirada (RF20), derivados pela view pedidos_retirada_api. */
export const WITHDRAWAL_REQUEST_STATUSES = [
  'Pendente',
  'Efetivada',
  'Encerrada por retirada direta',
];
export type WithdrawalRequestStatus =
  | 'Pendente'
  | 'Efetivada'
  | 'Encerrada por retirada direta';

export class WithdrawalRequestDto {
  @ApiPropertyOptional({
    maxLength: 2000,
    example: 'Indisponibilidade para continuar',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason?: string;
}

export class WithdrawalRequestResponseDto {
  @ApiProperty({ format: 'uuid' })
  requestId!: string;

  @ApiProperty({ format: 'uuid' })
  studyId!: string;

  @ApiProperty({ format: 'uuid' })
  participationId!: string;

  @ApiProperty({
    enum: WITHDRAWAL_REQUEST_STATUSES,
    description:
      'Pendente aguarda o Coordenador. Efetivada foi aplicada pelo Coordenador (RF20). Encerrada por retirada direta indica que a equipe registrou a retirada pelo RF16 antes da decisão; o pedido sai da fila.',
  })
  requestStatus!: WithdrawalRequestStatus;

  @ApiProperty({ enum: ['Ativo', 'Retirado', 'Concluído'] })
  participationStatus!: string;

  @ApiProperty({ type: String, nullable: true })
  reason!: string | null;

  @ApiPropertyOptional({ example: 'Bianca Oliveira', nullable: true })
  participantName?: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  requestedAt!: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  completedAt!: string | null;
}
