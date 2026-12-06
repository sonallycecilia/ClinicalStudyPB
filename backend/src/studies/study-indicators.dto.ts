import { ApiProperty, OmitType } from '@nestjs/swagger';

export class StudyIndicatorsResponseDto {
  @ApiProperty({ format: 'uuid' })
  studyId!: string;

  @ApiProperty({ example: 12 })
  candidateCount!: number;

  @ApiProperty({ example: 8 })
  includedCount!: number;

  @ApiProperty({ example: 2 })
  availableSlots!: number;

  @ApiProperty({ example: 4 })
  completedVisitCount!: number;

  @ApiProperty({ example: 3 })
  pendingVisitCount!: number;

  @ApiProperty({ type: Number, nullable: true, example: 25 })
  withdrawalRatePercent!: number | null;
}

export class StudyReportGroupDto {
  @ApiProperty()
  status!: string;

  @ApiProperty()
  count!: number;
}

export class StudyReportHeaderDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;
}

export class StudyReportSummaryDto extends OmitType(
  StudyIndicatorsResponseDto,
  ['studyId'] as const,
) {}

export class StudyReportResponseDto {
  @ApiProperty({ type: StudyReportHeaderDto })
  study!: StudyReportHeaderDto;

  @ApiProperty({ format: 'date-time' })
  generatedAt!: string;

  @ApiProperty({ type: StudyReportSummaryDto })
  summary!: StudyReportSummaryDto;

  @ApiProperty({ type: [StudyReportGroupDto] })
  recruitment!: StudyReportGroupDto[];

  @ApiProperty({ type: [StudyReportGroupDto] })
  visits!: StudyReportGroupDto[];
}
