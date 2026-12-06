import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { AuthenticatedHttpClient } from '../../api/http';
import {
  DEMO_VISIT_ID,
  isParticipantVisitsDemoEnabled,
  participantVisitsDemoService,
  resetParticipantVisitsDemo,
  setDemoConfirmationFailureOnce,
} from '../participantVisitsDemoApi';

const client: AuthenticatedHttpClient = {
  get: async () => null,
  post: async () => ({}),
};

beforeEach(() => {
  resetParticipantVisitsDemo();
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-03T12:00:00.000Z'));
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  resetParticipantVisitsDemo();
});

async function confirm() {
  const promise = participantVisitsDemoService.confirmAttendance(client, DEMO_VISIT_ID);
  await jest.runAllTimersAsync();
  return promise;
}

describe('modo de demonstração de confirmação', () => {
  it('só habilita explicitamente em desenvolvimento', () => {
    const previous = process.env.EXPO_PUBLIC_DEMO_CONFIRMATION;
    process.env.EXPO_PUBLIC_DEMO_CONFIRMATION = '1';
    expect(isParticipantVisitsDemoEnabled()).toBe(__DEV__);
    process.env.EXPO_PUBLIC_DEMO_CONFIRMATION = '0';
    expect(isParticipantVisitsDemoEnabled()).toBe(false);
    if (previous === undefined) delete process.env.EXPO_PUBLIC_DEMO_CONFIRMATION;
    else process.env.EXPO_PUBLIC_DEMO_CONFIRMATION = previous;
  });
  it('retorna uma visita futura, agendada e não confirmada', async () => {
    const result = await participantVisitsDemoService.listForAuthenticatedParticipant('upcoming', client);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(expect.objectContaining({
      id: DEMO_VISIT_ID,
      status: 'Agendada',
      attendanceConfirmed: false,
      confirmedAt: null,
    }));
  });

  it('retorna histórico vazio no adaptador local', async () => {
    await expect(participantVisitsDemoService.listForAuthenticatedParticipant('history', client))
      .resolves.toEqual([]);
  });

  it('confirma, preserva Agendada e recupera a confirmação em nova consulta', async () => {
    const response = await confirm();
    expect(response).toEqual(expect.objectContaining({
      scheduledVisitId: DEMO_VISIT_ID,
      status: 'Agendada',
      attendanceConfirmed: true,
    }));
    expect(response.confirmedAt).toBeTruthy();

    const visits = await participantVisitsDemoService.listForAuthenticatedParticipant('upcoming', client);
    expect(visits[0].attendanceConfirmed).toBe(true);
    expect(visits[0].confirmedAt).toBe(response.confirmedAt);
  });

  it('preserva o mesmo confirmedAt em confirmação repetida', async () => {
    const first = await confirm();
    const second = await confirm();
    expect(second.confirmedAt).toBe(first.confirmedAt);
  });

  it('falha uma vez e permite nova tentativa', async () => {
    setDemoConfirmationFailureOnce();
    await expect(confirm()).rejects.toThrow('Não foi possível confirmar');

    const visits = await participantVisitsDemoService.listForAuthenticatedParticipant('upcoming', client);
    expect(visits[0].attendanceConfirmed).toBe(false);
    expect(visits[0].confirmedAt).toBeNull();

    const response = await confirm();
    expect(response.attendanceConfirmed).toBe(true);
  });

  it('rejeita confirmação de outro identificador', async () => {
    const promise = participantVisitsDemoService.confirmAttendance(client, 'outra-visita');
    const assertion = expect(promise).rejects.toThrow('Não foi possível confirmar');
    await jest.runAllTimersAsync();
    await assertion;
  });
});