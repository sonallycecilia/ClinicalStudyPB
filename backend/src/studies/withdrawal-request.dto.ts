import { Transform } from 'class-transformer';
import { ValidateIf, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

  @ApiProperty({ enum: ['Pendente', 'Efetivada'] })
  requestStatus!: 'Pendente' | 'Efetivada';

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
