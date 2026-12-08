import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  createParticipantRescheduleService,
  isRescheduleRequestResponse,
  validateRescheduleRequestForm,
} from '../participantRescheduleApi';
import type { Visit } from '../participantVisitsApi';
import { localDateKey } from '../dateOnly';

const now = new Date(2026, 11, 3, 12);
const originalDate = new Date(2026, 11, 15, 9, 30);
const suggestedDate = localDateKey(new Date(2026, 11, 20, 12));
const visit: Visit = {
  id: 'visit-real',
  participationId: 'demo-participation',
  studyId: 'study-real',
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
  scheduledVisitId: 'visit-real',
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

describe('serviço real de reagendamento', () => {
  it('envia motivo e data pela API e preserva a data vigente', async () => {
    const post = jest.fn<(path: string, body: object) => Promise<unknown>>(async () => ({
      requestId: 'request-real',
      scheduledVisitId: 'visit-real',
      requestStatus: 'Pendente',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    }));
    const client = { get: async () => null, post };
    const service = createParticipantRescheduleService({
      demoEnabled: false,
      client,
      findVisit: id => id === visit.id ? visit : undefined,
    });
    await expect(service.createRequest(input)).resolves.toEqual(expect.objectContaining({
      requestId: 'request-real',
      scheduledVisitId: 'visit-real',
      requestStatus: 'Pendente',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    }));
    expect(post).toHaveBeenCalledWith('/me/visits/visit-real/reschedule-requests', {
      reason: 'Compromisso acadêmico.',
      suggestedDate,
    });
    expect(visit).toEqual(expect.objectContaining({
      scheduledAt: originalDate.toISOString(),
      status: 'Agendada',
      attendanceConfirmed: true,
    }));
  });

  it('exige sessão autenticada', async () => {
    const service = createParticipantRescheduleService({ demoEnabled: false, findVisit: () => visit });
    await expect(service.createRequest(input)).rejects.toThrow('sessão do participante');
  });

  it('aceita estados persistidos de aprovação e recusa e recusa respostas incompletas', () => {
    expect(isRescheduleRequestResponse({ ...input, requestId: 81 })).toBe(false);
    expect(isRescheduleRequestResponse({
      requestId: 81,
      scheduledVisitId: 'visit-real',
      requestStatus: 'Aceita',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    })).toBe(true);
    expect(isRescheduleRequestResponse({
      requestId: 'request-recusada',
      scheduledVisitId: 'visit-real',
      requestStatus: 'Recusada',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    })).toBe(true);
    expect(isRescheduleRequestResponse({
      requestId: 81,
      scheduledVisitId: '',
      requestStatus: 'Pendente',
      scheduledDate: localDateKey(originalDate),
      suggestedDate,
    })).toBe(false);
  });
});
