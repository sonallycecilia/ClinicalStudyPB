import type { AuthenticatedHttpClient } from '../api/http';
import { hasStrings, invalidListResponse, isDate, isRecord } from '../api/validation';
import { isDateKey } from './dateOnly';

export type VisitStatus = 'Agendada' | 'Realizada' | 'Ausente' | 'Cancelada';
export type VisitScope = 'upcoming' | 'history';

// S3-PO-03, E10. Location, code and preparation are absent from this contract.
export interface ParticipantVisit {
  id: string;
  participationId: string;
  studyId: string;
  studyTitle: string;
  plannedVisitName: string;
  plannedVisitOrder: number;
  scheduledAt: string;
  status: VisitStatus;
  realizedAt: string | null;
  attendanceConfirmed?: boolean;
  confirmedAt?: string | null;
  latestRescheduleRequest?: {
    requestId: number | string;
    requestStatus: 'Pendente' | 'Aceita' | 'Recusada' | 'Cancelada';
    suggestedDate: string | null;
  } | null;
}

// Optional presentation metadata: never manufacture these fields for API data.
export interface Visit extends ParticipantVisit {
  code?: string;
  location?: string;
  address?: string;
  preparation?: string;
}

export interface ParticipantVisitsService {
  listForAuthenticatedParticipant(scope: VisitScope, client: AuthenticatedHttpClient): Promise<Visit[]>;
  confirmAttendance(client: AuthenticatedHttpClient, scheduledVisitId: string): Promise<VisitConfirmationResponse>;
}

export interface VisitConfirmationResponse {
  scheduledVisitId: string | number;
  scheduledDate: string;
  status: VisitStatus;
  attendanceConfirmed: boolean;
  confirmedAt: string;
}

function isLatestRescheduleRequest(value: unknown): boolean {
  if (value === null) return true;
  return isRecord(value)
    && (typeof value.requestId === 'string' || typeof value.requestId === 'number')
    && ['Pendente', 'Aceita', 'Recusada', 'Cancelada'].includes(value.requestStatus as string)
    && (value.suggestedDate === null || isDateKey(value.suggestedDate));
}

function isParticipantVisit(value: unknown): value is ParticipantVisit {
  const hasConfirmationMetadata =
    value !== null
    && typeof value === 'object'
    && ('attendanceConfirmed' in value || 'confirmedAt' in value);
  return isRecord(value)
    && hasStrings(value, ['id', 'participationId', 'studyId', 'studyTitle', 'plannedVisitName'])
    && Number.isInteger(value.plannedVisitOrder)
    && isDate(value.scheduledAt)
    && ['Agendada', 'Realizada', 'Ausente', 'Cancelada'].includes(value.status as string)
    && (value.realizedAt === null || isDate(value.realizedAt))
    && (!hasConfirmationMetadata || (
      typeof value.attendanceConfirmed === 'boolean'
      && (value.confirmedAt === null || isDate(value.confirmedAt))
      && (!value.attendanceConfirmed || isDate(value.confirmedAt))
    ))
    && (!('latestRescheduleRequest' in value) || isLatestRescheduleRequest(value.latestRescheduleRequest));
}

export function isVisitConfirmationResponse(value: unknown): value is VisitConfirmationResponse {
  return isRecord(value)
    && (typeof value.scheduledVisitId === 'string' || typeof value.scheduledVisitId === 'number')
    && isDate(value.scheduledDate)
    && value.status === 'Agendada'
    && value.attendanceConfirmed === true
    && isDate(value.confirmedAt);
}

// No /studies/:id/visits fallback: that route is RF06 and is not participant data.
export const participantVisitsService: ParticipantVisitsService = {
  async listForAuthenticatedParticipant(scope, client) {
    const data = await client.get(`/me/visits?scope=${encodeURIComponent(scope)}`);
    if (!Array.isArray(data) || !data.every(isParticipantVisit)) throw invalidListResponse();
    return data;
  },
  async confirmAttendance(client, scheduledVisitId) {
    if (!client.put) throw new Error('Este cliente não permite confirmar presença.');
    const data = await client.put(`/me/visits/${encodeURIComponent(scheduledVisitId)}/confirmation`);
    if (!isVisitConfirmationResponse(data)
      || String(data.scheduledVisitId) !== String(scheduledVisitId)) {
      throw new Error('O servidor retornou dados em formato inválido. Tente novamente.');
    }
    return data;
  },
};

export function visitsForScope(visits: Visit[], scope: VisitScope): Visit[] {
  // E10 compares the full instant, including its timezone, and excludes overdue appointments.
  const now = Date.now();
  return visits.filter(visit => scope === 'upcoming'
    ? visit.status === 'Agendada' && Date.parse(visit.scheduledAt) > now
    : ['Realizada', 'Ausente', 'Cancelada'].includes(visit.status))
    .sort((a, b) => (Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)) * (scope === 'upcoming' ? 1 : -1));
}

const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export function visitDateLabels(scheduledAt: string) {
  const date = new Date(scheduledAt);
  return {
    date: `${String(date.getDate()).padStart(2, '0')} ${months[date.getMonth()]} ${date.getFullYear()}`,
    day: days[date.getDay()],
    time: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
  };
}
