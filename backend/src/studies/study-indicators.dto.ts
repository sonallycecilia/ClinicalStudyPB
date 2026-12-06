import { ApiProperty } from '@nestjs/swagger';

export class StudyIndicatorsResponseDto {
  @ApiProperty({ example: 12 })
  candidates!: number;

  @ApiProperty({ example: 8 })
  included!: number;

  @ApiProperty({
    example: 2,
    description: 'Vagas disponíveis conforme a regra de inclusão.',
  })
  availableSlots!: number;

  @ApiProperty({ example: 5 })
  completedVisits!: number;

  @ApiProperty({ example: 3, description: 'Visitas com situação Agendada.' })
  pendingVisits!: number;

  @ApiProperty({
    example: 12.5,
    description:
      'Percentual de retirados entre os incluídos, ou zero sem inclusões.',
  })
  withdrawalRate!: number;
}
