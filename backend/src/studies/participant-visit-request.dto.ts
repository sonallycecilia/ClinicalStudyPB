import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
} from 'class-validator';

export class RescheduleVisitDto {
  @ApiProperty({ example: 'Conflito de horário' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiProperty({ format: 'date-time', example: '2030-01-20T09:00:00-03:00' })
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
  )
  suggestedAt!: string;
}

export class RescheduleDecisionDto {
  @ApiProperty({ enum: ['Aceita', 'Recusada'] })
  @IsIn(['Aceita', 'Recusada'])
  status!: 'Aceita' | 'Recusada';
}

export class RescheduleVisitDateDto {
  @ApiProperty({ example: 'Conflito de horário' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiProperty({ format: 'date', example: '2030-01-20' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  suggestedDate!: string;
}

export class VisitConfirmationResponseDto {
  @ApiProperty({ format: 'uuid' })
  scheduledVisitId!: string;
  @ApiProperty({ format: 'date' })
  scheduledDate!: string;
  @ApiProperty({ example: 'Agendada' })
  status!: string;
  @ApiProperty()
  attendanceConfirmed!: boolean;
  @ApiProperty({ format: 'date-time' })
  confirmedAt!: Date;
}

export class RescheduleVisitResponseDto {
  @ApiProperty({ format: 'uuid' })
  requestId!: string;
  @ApiProperty({ format: 'uuid' })
  participationId!: string;
  @ApiProperty({ format: 'uuid' })
  scheduledVisitId!: string;
  @ApiProperty({ example: 'Bianca Oliveira' })
  participantName!: string;
  @ApiProperty({ example: 'Consulta inicial' })
  visitName!: string;
  @ApiProperty({ enum: ['Pendente', 'Aceita', 'Recusada', 'Cancelada'] })
  requestStatus!: string;
  @ApiProperty({ format: 'date' })
  scheduledDate!: string;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  suggestedDate!: string | null;
  @ApiProperty({ type: String, nullable: true })
  reason!: string | null;
}

export class VisitRequestResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  visitId!: string;

  @ApiProperty({ enum: ['Aceita', 'Pendente'] })
  status!: 'Aceita' | 'Pendente';

  @ApiProperty({ format: 'date-time' })
  requestedAt!: Date;

  @ApiProperty({ type: String, nullable: true })
  reason!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  suggestedAt!: Date | null;
}
