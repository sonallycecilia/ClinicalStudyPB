import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { DEMO_STUDY_ID, DEMO_VISIT_ID } from '../participantVisitsDemoApi';
import {
  createParticipantRescheduleService,
  isRescheduleRequestResponse,
  RescheduleRequestConflictError,
  validateRescheduleRequestForm,
} from '../participantRescheduleApi';
import type { Visit } from '../participantVisitsApi';
import { localDateKey } from '../dateOnly';

const now = new Date(2026, 11, 3, 12);
const originalDate = new Date(2026, 11, 15, 9, 30);
const suggestedDate = localDateKey(new Date(2026, 11, 20, 12));
const visit: Visit = {
  id: DEMO_VISIT_ID,
  participationId: 'demo-participation',
  studyId: DEMO_STUDY_ID,
  studyTitle: 'Estudo demonstrativo',
  plannedVisitName: 'Visita demonstrativa',
  plannedVisitOrder: 1,
  scheduledAt: originalDate.toISOString(),
  status: 'Agendada',
  realizedAt: null,
  attendanceConfirmed: true,
  confirmedAt: '2026-12-01T10:00:00.000Z',
};
const input = {
  scheduledVisitId: DEMO_VISIT_ID,
  reason: 'Compromisso acadêmico.',
  suggestedDate,
};

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(now.getTime());
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('validação do pedido de reagendamento', () => {
  it('rejeita motivo vazio ou composto por espaços', () => {
    for (const reason of ['', '   \t  ']) {
      expect(validateRescheduleRequestForm({ reason, suggestedDate, scheduledAt: originalDate.toISOString(), today: now }))
        .toEqual({ reason: 'Informe o motivo do pedido.' });
    }
  });

  it.each([
    [localDateKey(new Date(2026, 11, 2, 12)), 'A nova data deve ser posterior a hoje.'],
    [localDateKey(now), 'A nova data deve ser posterior a hoje.'],
    [localDateKey(originalDate), 'A nova data deve ser diferente da data vigente.'],
  ])('rejeita data %s', (date, message) => {
    expect(validateRescheduleRequestForm({
      reason: 'Motivo válido',
      suggestedDate: date,
      scheduledAt: originalDate.toISOString(),
      today: now,
    })).toEqual({ suggestedDate: message });
  });

  it('aceita motivo com espaços externos e data futura diferente da vigente', () => {
    expect(validateRescheduleRequestForm({
      reason: '  Motivo válido  ',
      suggestedDate,
      scheduledAt: originalDate.toISOString(),
      today: now,
    })).toEqual({});
  });
});

describe('serviço de demonstração de reagendamento', () => {
  it('devolve protocolo pendente simulado, idempotente e sem alterar a visita original', async () => {
    jest.useFakeTimers();
    const service = createParticipantRescheduleService({
      demoEnabled: true,
      findVisit: id => id === visit.id ? visit : undefined,
    });
    const firstPromise = service.createRequest(input);
    await jest.advanceTimersByTimeAsync(350);
    const first = await firstPromise;
    await expect(service.createRequest(input)).resolves.toEqual(first);
    expect(service.simulated).toBe(__DEV__);
    expect(first).toEqual(expect.objectContaining({
      requestId: 81,
      scheduledVisitId: DEMO_VISIT_ID,
      requestStatus: 'Pendente',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    }));
    expect(visit).toEqual(expect.objectContaining({
      scheduledAt: originalDate.toISOString(),
      status: 'Agendada',
      attendanceConfirmed: true,
    }));
  });

  it('retorna conflito para dados diferentes durante um pedido pendente', async () => {
    jest.useFakeTimers();
    const service = createParticipantRescheduleService({
      demoEnabled: true,
      findVisit: id => id === visit.id ? visit : undefined,
    });
    const firstPromise = service.createRequest(input);
    await jest.advanceTimersByTimeAsync(350);
    await firstPromise;
    await expect(service.createRequest({ ...input, reason: 'Outro motivo' }))
      .rejects.toBeInstanceOf(RescheduleRequestConflictError);
  });

  it('não gera sucesso quando a simulação está desabilitada ou o identificador não é demonstrativo', async () => {
    const disabled = createParticipantRescheduleService({ demoEnabled: false, findVisit: () => visit });
    await expect(disabled.createRequest(input)).rejects.toThrow('desabilitada');

    const regularVisitService = createParticipantRescheduleService({
      demoEnabled: true,
      findVisit: () => ({ ...visit, id: 'real-visit', studyId: 'real-study' }),
    });
    await expect(regularVisitService.createRequest({ ...input, scheduledVisitId: 'real-visit' }))
      .rejects.toThrow('somente para a visita demonstrativa');
  });

  it('recusa resposta incompleta ou com estado não pendente', () => {
    expect(isRescheduleRequestResponse({ ...input, requestId: 81 })).toBe(false);
    expect(isRescheduleRequestResponse({
      requestId: 81,
      scheduledVisitId: DEMO_VISIT_ID,
      requestStatus: 'Aceita',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    })).toBe(false);
    expect(isRescheduleRequestResponse({
      requestId: 81,
      scheduledVisitId: '',
      requestStatus: 'Pendente',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    })).toBe(false);
  });
});
