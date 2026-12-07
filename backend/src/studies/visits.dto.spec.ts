import { BadRequestException, UnprocessableEntityException, ValidationPipe } from '@nestjs/common';
import {
  CreatePlannedVisitRequestDto,
  CreateVisitActivityRequestDto,
  UpdatePlannedVisitRequestDto,
} from '../swagger/api.models.js';

const validationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

const updateValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  exceptionFactory: (errors) => new UnprocessableEntityException(errors),
});

describe('DTOs de visitas previstas', () => {
  it('valida campos obrigatórios e limites da visita prevista', async () => {
    await expect(validationPipe.transform(
      { name: '   ', order: 1 },
      { type: 'body', metatype: CreatePlannedVisitRequestDto },
    )).rejects.toThrow(BadRequestException);
    await expect(validationPipe.transform(
      { name: 'Consulta', order: 0, intervalDays: -1 },
      { type: 'body', metatype: CreatePlannedVisitRequestDto },
    )).rejects.toThrow(BadRequestException);
    await expect(validationPipe.transform(
      { name: 'Consulta', order: 1, unexpected: true },
      { type: 'body', metatype: CreatePlannedVisitRequestDto },
    )).rejects.toThrow(BadRequestException);
  });

  it('transforma textos e valores opcionais da visita antes do service', async () => {
    const result = await validationPipe.transform(
      { name: ' Consulta inicial ', order: 1, description: '   ' },
      { type: 'body', metatype: CreatePlannedVisitRequestDto },
    );
    expect(result).toMatchObject({ name: 'Consulta inicial', order: 1, description: null });
  });

  it('valida campos parciais da visita e transforma strings vazias em null quando permitido', async () => {
    const result = await updateValidationPipe.transform(
      { name: ' Consulta de retorno ', intervalDays: 0, description: '   ' },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    );
    expect(result).toMatchObject({
      name: 'Consulta de retorno',
      intervalDays: 0,
      description: null,
    });

    await expect(updateValidationPipe.transform(
      { name: '   ' },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
    await expect(updateValidationPipe.transform(
      { name: null },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
    await expect(updateValidationPipe.transform(
      { order: 0 },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
    await expect(updateValidationPipe.transform(
      { order: null },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
    await expect(updateValidationPipe.transform(
      { intervalDays: -1 },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
    await expect(updateValidationPipe.transform(
      { unexpected: true },
      { type: 'body', metatype: UpdatePlannedVisitRequestDto },
    )).rejects.toThrow(UnprocessableEntityException);
  });

  it('valida e transforma os campos obrigatórios e opcionais da atividade', async () => {
    const result = await validationPipe.transform(
      { name: ' Coleta de sinais vitais ', type: ' Exame ', description: ' Aferir pressão. ' },
      { type: 'body', metatype: CreateVisitActivityRequestDto },
    );
    expect(result).toMatchObject({
      name: 'Coleta de sinais vitais',
      type: 'Exame',
      description: 'Aferir pressão.',
    });

    await expect(validationPipe.transform(
      { name: 'Atividade', type: ' ' },
      { type: 'body', metatype: CreateVisitActivityRequestDto },
    )).rejects.toThrow(BadRequestException);
  });
});
