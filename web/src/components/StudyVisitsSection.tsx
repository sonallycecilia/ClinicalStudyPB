import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { ORDER_CONFLICT, UNEXPECTED_VISITS_LOAD_ERROR, UNEXPECTED_VISITS_SAVE_ERROR, VisitsApiError, listVisitsWithActivities, savePlannedVisit, visitsApi } from '../studies/visitsApi';
import type { PlannedVisit, PlannedVisitInput, PlannedVisitUpdate, PlannedVisitWithActivities, VisitActivityInput } from '../studies/visitsApi';
import { useScheduledVisits } from '../visits/useScheduledVisits';

// Mesmos limites do CreatePlannedVisitRequestDto e do CreateVisitActivityRequestDto no backend.
const MAX_NAME_LENGTH = 150;
const MAX_TYPE_LENGTH = 50;
const MAX_DESCRIPTION_LENGTH = 2000;
// ordem e intervalo_dias são colunas INTEGER no PostgreSQL; acima disso o banco recusa o valor.
const MAX_INTEGER = 2147483647;
const REQUIRED = 'Este campo é obrigatório.';

interface VisitForm {
  name: string;
  order: string;
  intervalDays: string;
  description: string;
}

/** Atividade preenchida no formulário; `key` existe somente na interface e não é enviada à API. */
interface ActivityDraft extends VisitActivityInput {
  key: string;
  description: string;
}

type FieldErrors = Record<string, string>;
type ActivityField = 'name' | 'type' | 'description';

// Textos são comparados sem os espaços das pontas, como o @Transform do backend; só espaços conta como vazio.
function textError(value: string, maxLength: number, required: boolean): string {
  const { length } = value.trim();
  if (length === 0) return required ? REQUIRED : '';
  return length > maxLength ? `Informe no máximo ${maxLength} caracteres.` : '';
}

// Equivale a @IsInt() + @Min(min): recusa decimais, negativos abaixo do mínimo e textos.
function integerError(value: string, min: number, required: boolean): string {
  const text = value.trim();
  if (text === '') return required ? REQUIRED : '';
  if (!/^-?\d+$/.test(text) || Number(text) < min) return `Informe um número inteiro maior ou igual a ${min}.`;
  return Number(text) > MAX_INTEGER ? `Informe um número de no máximo ${MAX_INTEGER}.` : '';
}

function visitFieldError(field: keyof VisitForm, form: VisitForm, usedOrders: number[]): string {
  switch (field) {
    case 'name': return textError(form.name, MAX_NAME_LENGTH, true);
    case 'order': return integerError(form.order, 1, true)
      || (usedOrders.includes(Number(form.order)) ? ORDER_CONFLICT : '');
    case 'intervalDays': return integerError(form.intervalDays, 0, false);
    case 'description': return textError(form.description, MAX_DESCRIPTION_LENGTH, false);
  }
}

function activityFieldError(field: ActivityField, activity: ActivityDraft): string {
  if (field === 'description') return textError(activity.description, MAX_DESCRIPTION_LENGTH, false);
  return field === 'name' ? textError(activity.name, MAX_NAME_LENGTH, true) : textError(activity.type, MAX_TYPE_LENGTH, true);
}

const VISIT_FIELDS: (keyof VisitForm)[] = ['name', 'order', 'intervalDays', 'description'];
const ACTIVITY_FIELDS: ActivityField[] = ['name', 'type', 'description'];
const activityErrorKey = (key: string, field: string) => `${key}-${field}`;

function withoutEmpty(entries: [string, string][]): FieldErrors {
  return Object.fromEntries(entries.filter(([, message]) => message));
}

function validateVisit(form: VisitForm, usedOrders: number[]): FieldErrors {
  return withoutEmpty(VISIT_FIELDS.map((field) => [field, visitFieldError(field, form, usedOrders)]));
}

function validateActivities(activities: ActivityDraft[]): FieldErrors {
  return withoutEmpty(activities.flatMap((activity) =>
    ACTIVITY_FIELDS.map((field): [string, string] => [activityErrorKey(activity.key, field), activityFieldError(field, activity)])));
}

function toVisitInput(form: VisitForm): PlannedVisitInput {
  return {
    name: form.name.trim(),
    order: Number(form.order.trim()),
    intervalDays: form.intervalDays.trim() === '' ? null : Number(form.intervalDays.trim()),
    description: form.description.trim() || null,
  };
}

function toActivityInput(activity: ActivityDraft): ActivityDraft {
  return { ...activity, name: activity.name.trim(), type: activity.type.trim(), description: activity.description.trim() };
}

function intervalLabel(intervalDays: number | null): string {
  if (intervalDays === null) return 'Intervalo não informado';
  if (intervalDays === 0) return 'No mesmo dia da visita anterior';
  return `${intervalDays} ${intervalDays === 1 ? 'dia' : 'dias'} após a visita anterior`;
}

function activitiesLabel(count: number): string {
  return `${count} ${count === 1 ? 'atividade' : 'atividades'}`;
}

function VisitField({ label, required = false, error, hint, children }: { label: string; required?: boolean; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="study-field">
      <span>{label}{required && <> <b>*</b></>}</span>
      {children}
      {hint && <small className="study-field-hint">{hint}</small>}
      {error && <small role="alert" className="study-field-error">{error}</small>}
    </label>
  );
}

const ACTIVITY_TYPES_LIST_ID = 'study-visit-activity-types';

function ActivityFields({ activity, errors, disabled, onChange }: { activity: ActivityDraft; errors: FieldErrors; disabled: boolean; onChange: (field: ActivityField, value: string) => void }) {
  const error = (field: ActivityField) => errors[activityErrorKey(activity.key, field)];
  return (
    <>
      <div className="study-visit-activity-fields">
        <VisitField label="Nome da atividade" required error={error('name')}>
          <input value={activity.name} onChange={(event) => onChange('name', event.target.value)} placeholder="Ex.: Coleta de sinais vitais" aria-invalid={Boolean(error('name'))} disabled={disabled} required />
        </VisitField>
        <VisitField label="Tipo" required error={error('type')} hint={`Máximo de ${MAX_TYPE_LENGTH} caracteres.`}>
          <input list={ACTIVITY_TYPES_LIST_ID} value={activity.type} onChange={(event) => onChange('type', event.target.value)} placeholder="Ex.: Exame" aria-invalid={Boolean(error('type'))} disabled={disabled} required />
        </VisitField>
      </div>
      <VisitField label="Descrição da atividade" error={error('description')} hint={`Opcional. Máximo de ${MAX_DESCRIPTION_LENGTH} caracteres.`}>
        <textarea className="study-visit-textarea" value={activity.description} onChange={(event) => onChange('description', event.target.value)} placeholder="Ex.: Aferir pressão arterial e frequência cardíaca." aria-invalid={Boolean(error('description'))} disabled={disabled} />
      </VisitField>
    </>
  );
}

/** Sugere tipos já usados no estudo; a API aceita qualquer texto. */
function ActivityTypesList({ knownTypes }: { knownTypes: string[] }) {
  return <datalist id={ACTIVITY_TYPES_LIST_ID}>{knownTypes.map((type) => <option key={type} value={type} />)}</datalist>;
}

function ActivitiesList({ visit }: { visit: PlannedVisitWithActivities }) {
  if (visit.activities.length === 0) return <div className="study-empty-state">Nenhuma atividade cadastrada.</div>;
  return (
    <ul className="study-criteria-list" aria-label={`Atividades de ${visit.name}`}>
      {visit.activities.map((activity) => <li className="study-criteria-item" key={activity.id}>
        <div className="study-visit-activity">
          <strong>{activity.name}</strong>
          <span className="study-visit-activity-type">{activity.type}</span>
        </div>
        {activity.description && <p className="study-visit-description">{activity.description}</p>}
      </li>)}
    </ul>
  );
}

interface AddActivityDialogProps {
  studyId: string;
  visit: PlannedVisitWithActivities;
  knownTypes: string[];
  /** `changed` indica que algo pode ter sido gravado ou recusado pela API, para atualizar a listagem. */
  onClose: (changed: boolean) => void;
  onSaved: () => void;
}

/**
 * S3C-W1-02 — acrescenta uma atividade a uma visita prevista já gravada (POST .../visits/:visitId/activities).
 * As atividades anteriores continuam visíveis no diálogo, somente para consulta.
 */
function AddActivityDialog({ studyId, visit, knownTypes, onClose, onSaved }: AddActivityDialogProps) {
  const { request } = useAuth();
  const [activity, setActivity] = useState<ActivityDraft>({ key: 'new-activity', name: '', type: '', description: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<VisitsApiError | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const titleId = `study-visit-add-activity-title-${visit.id}`;

  function update(field: ActivityField, value: string) {
    const next = { ...activity, [field]: value };
    setActivity(next);
    const key = activityErrorKey(activity.key, field);
    const message = activityFieldError(field, next);
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = Object.fromEntries(Object.entries(current).filter(([item]) => item !== key));
      return message ? { ...rest, [key]: message } : rest;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const validation = validateActivities([activity]);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    savingRef.current = true;
    setIsSaving(true);
    setSubmitError(null);
    // A visita já existe: somente a atividade é enviada, com o identificador da visita na rota.
    // Depois de uma falha incerta, a API é consultada antes de reenviar; as atividades anteriores não contam.
    const knownIds = submitError?.retryable ? visit.activities.map((item) => item.id) : undefined;
    const result = await savePlannedVisit(request, studyId, visit, [toActivityInput(activity)], visit.id, knownIds);
    savingRef.current = false;
    setIsSaving(false);
    if (!result.error) return onSaved();
    setSubmitError(result.error);
    setErrors(Object.fromEntries(Object.entries(result.error.fieldErrors).map(([field, message]) => [activityErrorKey(activity.key, field), message])));
  }

  function close() {
    if (!isSaving) onClose(submitError !== null);
  }

  return (
    <div className="study-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="study-form-panel study-visit-form-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="study-form-heading">
          <h2 id={titleId}>Adicionar atividade à visita</h2>
        </div>
        <p className="study-criteria-description"><span className="study-visit-order">Visita {visit.order}</span> {visit.name}</p>
        <section className="study-visit-activities" aria-labelledby={`${titleId}-current`}>
          <div className="study-criteria-group-heading">
            <h3 id={`${titleId}-current`}>Atividades já cadastradas</h3>
            <span className="study-status status-planejamento">{activitiesLabel(visit.activities.length)}</span>
          </div>
          <ActivitiesList visit={visit} />
        </section>
        <form className="study-form" noValidate onSubmit={(event) => void submit(event)}>
          <fieldset className="study-visit-activity-fieldset" aria-label="Nova atividade">
            <div className="study-visit-activity-heading">
              <h4>Nova atividade</h4>
            </div>
            <ActivityFields activity={activity} errors={errors} disabled={isSaving} onChange={update} />
          </fieldset>
          <ActivityTypesList knownTypes={knownTypes} />
          {submitError && <div className="study-criteria-load-error">
            <p role="alert" className="form-error">{submitError.message}</p>
          </div>}
          <div className="study-form-actions">
            <button className="button button-outline" type="button" onClick={close} disabled={isSaving}>Cancelar</button>
            <button className="button button-primary" type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : submitError?.retryable ? 'Tentar novamente' : 'Adicionar atividade'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function toVisitForm(visit: PlannedVisit): VisitForm {
  return {
    name: visit.name,
    order: String(visit.order),
    intervalDays: visit.intervalDays === null ? '' : String(visit.intervalDays),
    description: visit.description ?? '',
  };
}

/** Somente os campos que diferem do que está gravado; a ordem não é enviada quando está bloqueada. */
function changedFields(form: VisitForm, visit: PlannedVisit, orderLocked: boolean): PlannedVisitUpdate {
  const input = toVisitInput(form);
  const changes: PlannedVisitUpdate = {};
  if (input.name !== visit.name) changes.name = input.name;
  if (!orderLocked && input.order !== visit.order) changes.order = input.order;
  if (input.intervalDays !== visit.intervalDays) changes.intervalDays = input.intervalDays;
  if (input.description !== visit.description) changes.description = input.description;
  return changes;
}

const NO_CHANGES = 'Nenhum campo foi alterado.';

interface EditVisitDialogProps {
  studyId: string;
  visit: PlannedVisitWithActivities;
  /** Ordens das outras visitas do estudo. */
  usedOrders: number[];
  /** Motivo do bloqueio da ordem (D09); `null` quando a ordem pode ser alterada. */
  orderLockReason: string | null;
  /** `changed` indica que a API pode ter gravado ou recusado algo, para atualizar a listagem. */
  onClose: (changed: boolean) => void;
  onSaved: (visit: PlannedVisit) => void;
}

/**
 * S3C-W1-03 — edita uma visita prevista gravada (PATCH .../visits/:visitId), partindo dos dados persistidos.
 * Em caso de erro, o formulário mantém o que foi digitado; as atividades aparecem somente para consulta.
 */
function EditVisitDialog({ studyId, visit, usedOrders, orderLockReason, onClose, onSaved }: EditVisitDialogProps) {
  const { request } = useAuth();
  const [form, setForm] = useState<VisitForm>(() => toVisitForm(visit));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<VisitsApiError | null>(null);
  const [noChanges, setNoChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const orderLocked = orderLockReason !== null;
  const titleId = `study-visit-edit-title-${visit.id}`;

  function updateForm<K extends keyof VisitForm>(key: K, value: VisitForm[K]) {
    const next = { ...form, [key]: value };
    setForm(next);
    setNoChanges(false);
    const message = visitFieldError(key, next, usedOrders);
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = Object.fromEntries(Object.entries(current).filter(([field]) => field !== key));
      return message ? { ...rest, [key]: message } : rest;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const validation = validateVisit(orderLocked ? { ...form, order: String(visit.order) } : form, usedOrders);
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;
    const changes = changedFields(form, visit, orderLocked);
    if (Object.keys(changes).length === 0) return setNoChanges(true);

    savingRef.current = true;
    setIsSaving(true);
    setSubmitError(null);
    try {
      const updated = await visitsApi.update(request, studyId, visit.id, changes);
      onSaved(updated);
    } catch (reason) {
      const error = reason instanceof VisitsApiError ? reason : new VisitsApiError(UNEXPECTED_VISITS_SAVE_ERROR, true);
      setSubmitError(error);
      setErrors(Object.fromEntries(Object.entries(error.fieldErrors).filter(([field]) => (VISIT_FIELDS as string[]).includes(field))));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  function close() {
    // Uma recusa pode indicar que a visita foi agendada ou alterada depois da consulta: a listagem é conferida de novo.
    if (!isSaving) onClose(submitError !== null);
  }

  return (
    <div className="study-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="study-form-panel study-visit-form-panel" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="study-form-heading">
          <h2 id={titleId}>Editar visita prevista</h2>
        </div>
        <form className="study-form" noValidate onSubmit={(event) => void submit(event)}>
          <div className="study-visit-fields">
            <VisitField label="Nome da visita" required error={errors.name} hint={`Máximo de ${MAX_NAME_LENGTH} caracteres.`}>
              <input value={form.name} onChange={(event) => updateForm('name', event.target.value)} aria-invalid={Boolean(errors.name)} disabled={isSaving} required />
            </VisitField>
            <VisitField label="Ordem" required error={errors.order} hint={orderLockReason ?? 'Posição da visita no estudo.'}>
              <input type="text" inputMode="numeric" value={form.order} onChange={(event) => updateForm('order', event.target.value)} aria-invalid={Boolean(errors.order)} disabled={isSaving || orderLocked} required />
            </VisitField>
            <VisitField label="Intervalo (dias)" error={errors.intervalDays} hint="Opcional. Dias após a visita anterior.">
              <input type="text" inputMode="numeric" value={form.intervalDays} onChange={(event) => updateForm('intervalDays', event.target.value)} placeholder="Ex.: 14" aria-invalid={Boolean(errors.intervalDays)} disabled={isSaving} />
            </VisitField>
          </div>
          <VisitField label="Descrição da visita" error={errors.description} hint={`Opcional. Máximo de ${MAX_DESCRIPTION_LENGTH} caracteres.`}>
            <textarea className="study-visit-textarea" value={form.description} onChange={(event) => updateForm('description', event.target.value)} aria-invalid={Boolean(errors.description)} disabled={isSaving} />
          </VisitField>

          <section className="study-visit-activities" aria-labelledby={`${titleId}-activities`}>
            <div className="study-criteria-group-heading">
              <h3 id={`${titleId}-activities`}>Atividades da visita</h3>
              <span className="study-status status-planejamento">{activitiesLabel(visit.activities.length)}</span>
            </div>
            <ActivitiesList visit={visit} />
          </section>

          {noChanges && <p role="status" className="study-field-hint">{NO_CHANGES}</p>}
          {submitError && <div className="study-criteria-load-error">
            <p role="alert" className="form-error">{submitError.message}</p>
          </div>}
          <div className="study-form-actions">
            <button className="button button-outline" type="button" onClick={close} disabled={isSaving}>Cancelar</button>
            <button className="button button-primary" type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : submitError?.retryable ? 'Tentar novamente' : 'Salvar alterações'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

interface VisitFormDialogProps {
  studyId: string;
  usedOrders: number[];
  knownTypes: string[];
  /** `saved` indica se algo foi gravado, para atualizar a listagem. */
  onClose: (saved: boolean) => void;
  onSaved: () => void;
}

function VisitFormDialog({ studyId, usedOrders, knownTypes, onClose, onSaved }: VisitFormDialogProps) {
  const { request } = useAuth();
  const nextKey = useRef(1);
  const [form, setForm] = useState<VisitForm>({ name: '', order: String(Math.max(0, ...usedOrders) + 1), intervalDays: '', description: '' });
  const [activities, setActivities] = useState<ActivityDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<VisitsApiError | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Depois de gravada, a visita não é enviada de novo: uma nova tentativa envia só as atividades pendentes.
  const [createdVisitId, setCreatedVisitId] = useState<string | null>(null);
  const [savedActivitiesCount, setSavedActivitiesCount] = useState(0);
  // Atividades criadas neste formulário; usadas para conferir na API o que uma falha incerta pode ter gravado.
  const [createdActivityIds, setCreatedActivityIds] = useState<string[]>([]);
  // Bloqueia um segundo envio antes mesmo de o botão ser desativado na próxima renderização.
  const savingRef = useRef(false);
  const visitLocked = isSaving || createdVisitId !== null;

  // Depois que um campo foi apontado como inválido, a mensagem acompanha o que é digitado.
  function revalidate(key: string, message: string) {
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = Object.fromEntries(Object.entries(current).filter(([field]) => field !== key));
      return message ? { ...rest, [key]: message } : rest;
    });
  }

  function updateForm<K extends keyof VisitForm>(key: K, value: VisitForm[K]) {
    const next = { ...form, [key]: value };
    setForm(next);
    revalidate(key, visitFieldError(key, next, usedOrders));
  }

  function addActivity() {
    setActivities((current) => [...current, { key: `activity-${nextKey.current++}`, name: '', type: '', description: '' }]);
  }

  function updateActivity(activity: ActivityDraft, field: ActivityField, value: string) {
    const next = { ...activity, [field]: value };
    setActivities((current) => current.map((item) => item.key === activity.key ? next : item));
    revalidate(activityErrorKey(activity.key, field), activityFieldError(field, next));
  }

  function removeActivity(key: string) {
    setActivities((current) => current.filter((item) => item.key !== key));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !field.startsWith(`${key}-`))));
  }

  /** Converte os campos recusados pela API (nomes do contrato) nas chaves de erro do formulário. */
  function serverFieldErrors(error: VisitsApiError, failedActivityKey: string | undefined): FieldErrors {
    const entries = Object.entries(error.fieldErrors);
    if (failedActivityKey) return Object.fromEntries(entries.map(([field, message]) => [activityErrorKey(failedActivityKey, field), message]));
    return Object.fromEntries(entries.filter(([field]) => (VISIT_FIELDS as string[]).includes(field)));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const validation = { ...(createdVisitId ? {} : validateVisit(form, usedOrders)), ...validateActivities(activities) };
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    savingRef.current = true;
    setIsSaving(true);
    setSubmitError(null);
    const pending = activities.map(toActivityInput);
    // Depois de falha de conexão ou 5xx, o backend pode ter gravado antes de a resposta se perder.
    const knownIds = submitError?.retryable ? createdActivityIds : undefined;
    const result = await savePlannedVisit(request, studyId, toVisitInput(form), pending, createdVisitId, knownIds);
    savingRef.current = false;
    setIsSaving(false);
    if (!result.error) return onSaved();

    // Mantém no formulário somente o que ainda não foi gravado, preservando o texto digitado.
    // Com a visita gravada, a falha é da primeira atividade pendente, pois elas são enviadas em ordem.
    const pendingKeys = new Set(result.pendingActivities.map((item) => item.key));
    setSavedActivitiesCount((count) => count + pending.length - result.pendingActivities.length);
    setActivities((current) => current.filter((item) => pendingKeys.has(item.key)));
    setCreatedVisitId(result.visitId);
    setCreatedActivityIds((current) => [...current, ...result.createdActivityIds]);
    setSubmitError(result.error);
    setErrors(serverFieldErrors(result.error, result.visitId ? result.pendingActivities[0]?.key : undefined));
  }

  function close() {
    // Uma falha incerta também pode ter gravado a visita: a listagem é consultada de novo.
    if (!isSaving) onClose(createdVisitId !== null || Boolean(submitError?.retryable));
  }

  const partialMessage = createdVisitId && `A visita foi salva${savedActivitiesCount > 0 ? ` com ${activitiesLabel(savedActivitiesCount)}` : ''}, mas ${activities.length === 1 ? '1 atividade não foi salva' : `${activities.length} atividades não foram salvas`}.`;

  return (
    <div className="study-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="study-form-panel study-visit-form-panel" role="dialog" aria-modal="true" aria-labelledby="study-visit-form-title">
        <div className="study-form-heading">
          <h2 id="study-visit-form-title">Cadastrar visita prevista</h2>
        </div>
        <form className="study-form" noValidate onSubmit={(event) => void submit(event)}>
          <div className="study-visit-fields">
            <VisitField label="Nome da visita" required error={errors.name} hint={`Máximo de ${MAX_NAME_LENGTH} caracteres.`}>
              <input value={form.name} onChange={(event) => updateForm('name', event.target.value)} placeholder="Ex.: Consulta inicial" aria-invalid={Boolean(errors.name)} disabled={visitLocked} required />
            </VisitField>
            <VisitField label="Ordem" required error={errors.order} hint="Posição da visita no estudo.">
              <input type="text" inputMode="numeric" value={form.order} onChange={(event) => updateForm('order', event.target.value)} aria-invalid={Boolean(errors.order)} disabled={visitLocked} required />
            </VisitField>
            <VisitField label="Intervalo (dias)" error={errors.intervalDays} hint="Opcional. Dias após a visita anterior.">
              <input type="text" inputMode="numeric" value={form.intervalDays} onChange={(event) => updateForm('intervalDays', event.target.value)} placeholder="Ex.: 14" aria-invalid={Boolean(errors.intervalDays)} disabled={visitLocked} />
            </VisitField>
          </div>
          <VisitField label="Descrição da visita" error={errors.description} hint={`Opcional. Máximo de ${MAX_DESCRIPTION_LENGTH} caracteres.`}>
            <textarea className="study-visit-textarea" value={form.description} onChange={(event) => updateForm('description', event.target.value)} placeholder="Ex.: Realizada após a inclusão do participante." aria-invalid={Boolean(errors.description)} disabled={visitLocked} />
          </VisitField>

          <section className="study-visit-activities" aria-labelledby="study-visit-activities-title">
            <div className="study-criteria-group-heading">
              <h3 id="study-visit-activities-title">Atividades da visita</h3>
              <span className="study-status status-planejamento">{activitiesLabel(activities.length)}</span>
            </div>
            {activities.length === 0 && <div className="study-empty-state">Nenhuma atividade adicionada. As atividades são opcionais.</div>}
            {activities.map((activity, index) => <fieldset className="study-visit-activity-fieldset" key={activity.key} aria-label={`Atividade ${index + 1}`}>
              <div className="study-visit-activity-heading">
                <h4>Atividade {index + 1}</h4>
                <button type="button" className="text-action delete-action" disabled={isSaving} aria-label={`Remover atividade ${index + 1}`} onClick={() => removeActivity(activity.key)}>Remover</button>
              </div>
              <ActivityFields activity={activity} errors={errors} disabled={isSaving} onChange={(field, value) => updateActivity(activity, field, value)} />
            </fieldset>)}
            <ActivityTypesList knownTypes={knownTypes} />
            <div className="study-form-actions study-visit-add-activity">
              <button className="button button-outline" type="button" disabled={isSaving} onClick={addActivity}>+ Adicionar atividade</button>
            </div>
          </section>

          {submitError && <div className="study-criteria-load-error">
            <p role="alert" className="form-error">{partialMessage ? `${partialMessage} ${submitError.message}` : submitError.message}</p>
          </div>}
          <div className="study-form-actions">
            <button className="button button-outline" type="button" onClick={close} disabled={isSaving}>{createdVisitId ? 'Fechar' : 'Cancelar'}</button>
            <button className="button button-primary" type="submit" disabled={isSaving}>{isSaving ? 'Salvando...' : createdVisitId ? 'Tentar novamente' : 'Cadastrar visita'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function useStudyVisits(studyId: string, onAccessLost?: () => void) {
  const { request } = useAuth();
  const accessLostRef = useRef(onAccessLost);
  accessLostRef.current = onAccessLost;
  const [visits, setVisits] = useState<PlannedVisitWithActivities[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<VisitsApiError | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    void listVisitsWithActivities(request, studyId, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setVisits(response);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setVisits([]);
          setLoadError(reason instanceof VisitsApiError ? reason : new VisitsApiError(UNEXPECTED_VISITS_LOAD_ERROR, true));
          // 403 na leitura: o estudo saiu do escopo da conta (ex.: vínculo revogado); a página decide o descarte.
          if (reason instanceof VisitsApiError && reason.status === 403) accessLostRef.current?.();
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [request, studyId, loadAttempt]);

  return { visits, isLoading, loadError, reload: () => setLoadAttempt((attempt) => attempt + 1) };
}

/**
 * Visitas previstas do estudo, com suas atividades; em estudo encerrado (`readOnly`) o backend recusa novos cadastros.
 * `onChanged` avisa a página depois de cada gravação, para que a agenda (RF12) mostre nomes, ordem e atividades atuais.
 */
export function StudyVisitsSection({ studyId, readOnly = false, readOnlyMessage = 'Estudo encerrado: as visitas podem ser consultadas, mas não é possível cadastrar novas.', onChanged, onAccessLost }: { studyId: string; readOnly?: boolean; readOnlyMessage?: string; onChanged?: () => void; onAccessLost?: () => void }) {
  const { visits, isLoading, loadError, reload } = useStudyVisits(studyId, onAccessLost);
  // A agenda só é consultada quando o estudo aceita alterações: ela decide quais visitas recebem atividades (D09).
  const schedule = useScheduledVisits(readOnly ? '' : studyId);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [activityVisitId, setActivityVisitId] = useState<string | null>(null);
  const [editVisitId, setEditVisitId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const knownTypes = [...new Set(visits.flatMap((visit) => visit.activities.map((activity) => activity.type)))];
  const activityVisit = visits.find((visit) => visit.id === activityVisitId);
  const editVisit = visits.find((visit) => visit.id === editVisitId);
  // Qualquer agendamento, em qualquer situação, bloqueia as atividades e a ordem da visita prevista (D09).
  const scheduledVisitIds = schedule.state.status === 'ready' ? new Set(schedule.state.visits.map((item) => item.plannedVisitId)) : null;

  function orderLockReason(visitId: string): string | null {
    if (schedule.state.status === 'error') return 'Não foi possível verificar os agendamentos: a ordem não pode ser alterada até a verificação.';
    if (!scheduledVisitIds) return 'Verificando agendamentos: a ordem fica bloqueada até a verificação.';
    return scheduledVisitIds.has(visitId) ? 'Visita com agendamento: a ordem não pode ser alterada.' : null;
  }

  function openEditForm(visitId: string) {
    setNotice('');
    setEditVisitId(visitId);
  }

  function closeEditForm(changed: boolean) {
    setEditVisitId(null);
    if (changed) { reload(); schedule.reload(); }
  }

  // Recarrega visitas e atividades: ao reabrir, o formulário parte do que ficou gravado.
  function finishEdit(updated: PlannedVisit) {
    setNotice(`Visita ${updated.name} atualizada com sucesso.`);
    setEditVisitId(null);
    reload();
    onChanged?.();
  }

  function closeForm(saved: boolean) {
    setIsFormOpen(false);
    if (saved) reload();
  }

  function finishSave() {
    setIsFormOpen(false);
    setNotice('Visita cadastrada com sucesso.');
    reload();
    onChanged?.();
  }

  function openActivityForm(visitId: string) {
    setNotice('');
    setActivityVisitId(visitId);
  }

  function closeActivityForm(changed: boolean) {
    setActivityVisitId(null);
    // Uma recusa pode indicar que a visita foi agendada depois da consulta; a agenda é conferida de novo.
    if (changed) { reload(); schedule.reload(); }
  }

  function finishActivitySave() {
    setNotice(activityVisit ? `Atividade adicionada à visita ${activityVisit.name}.` : 'Atividade adicionada com sucesso.');
    setActivityVisitId(null);
    reload();
    onChanged?.();
  }

  return (
    <section className="study-detail-section study-criteria-section study-visits-section" aria-labelledby="study-visits-title">
      <div className="study-visits-heading">
        <h2 id="study-visits-title">Visitas previstas</h2>
        {!readOnly && <button className="button button-primary" type="button" disabled={isLoading || Boolean(loadError)} onClick={() => { setNotice(''); setIsFormOpen(true); }}>+ Cadastrar visita</button>}
      </div>
      <p className="study-criteria-description">{readOnly ? readOnlyMessage : 'Visitas do protocolo em ordem de execução, com as atividades realizadas em cada uma.'}</p>
      {notice && <div className="notice" role="status"><span>{notice}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice('')}><X size={15} /></button></div>}
      {loadError && <div className="study-criteria-load-error">
        <p role="alert" className="form-error">{loadError.message}</p>
        {loadError.retryable && <button className="button button-outline" type="button" onClick={reload}>Tentar novamente</button>}
      </div>}
      {isLoading && <p role="status" className="study-empty-state">Carregando visitas...</p>}
      {!isLoading && !loadError && visits.length === 0 && <div className="study-empty-state">Nenhuma visita prevista cadastrada para este estudo.</div>}
      {!isLoading && !loadError && visits.length > 0 && <ol className="study-visits-list">
        {visits.map((visit) => <li key={visit.id}>
          <article className="study-criteria-group" aria-labelledby={`study-visit-${visit.id}`}>
            <div className="study-criteria-group-heading">
              <h3 id={`study-visit-${visit.id}`}><span className="study-visit-order">Visita {visit.order}</span> {visit.name}</h3>
              <span className="study-status status-planejamento">{activitiesLabel(visit.activities.length)}</span>
            </div>
            <p className="study-visit-interval"><CalendarClock size={13} /> {intervalLabel(visit.intervalDays)}</p>
            {visit.description && <p className="study-visit-description">{visit.description}</p>}
            <ActivitiesList visit={visit} />
            {!readOnly && scheduledVisitIds?.has(visit.id) && <p className="study-field-hint">Visita com agendamento: as atividades não podem ser alteradas.</p>}
            {!readOnly && <div className="study-form-actions study-visit-add-activity">
              <button className="button button-outline" type="button" aria-label={`Editar visita ${visit.name}`} onClick={() => openEditForm(visit.id)}>Editar visita</button>
              {scheduledVisitIds && !scheduledVisitIds.has(visit.id) && <button className="button button-outline" type="button" aria-label={`Adicionar atividade à visita ${visit.name}`} onClick={() => openActivityForm(visit.id)}>+ Adicionar atividade</button>}
            </div>}
          </article>
        </li>)}
      </ol>}
      {!readOnly && !isLoading && !loadError && visits.length > 0 && schedule.state.status === 'error' && <div className="study-criteria-load-error">
        <p className="form-error">Não foi possível verificar os agendamentos das visitas. A inclusão de atividades fica indisponível até a verificação.</p>
        <button className="button button-outline" type="button" onClick={schedule.reload}>Verificar agendamentos</button>
      </div>}
      {activityVisit && <AddActivityDialog
        studyId={studyId}
        visit={activityVisit}
        knownTypes={knownTypes}
        onClose={closeActivityForm}
        onSaved={finishActivitySave}
      />}
      {editVisit && <EditVisitDialog
        studyId={studyId}
        visit={editVisit}
        usedOrders={visits.filter((visit) => visit.id !== editVisit.id).map((visit) => visit.order)}
        orderLockReason={orderLockReason(editVisit.id)}
        onClose={closeEditForm}
        onSaved={finishEdit}
      />}
      {isFormOpen && <VisitFormDialog
        studyId={studyId}
        usedOrders={visits.map((visit) => visit.order)}
        knownTypes={knownTypes}
        onClose={closeForm}
        onSaved={finishSave}
      />}
    </section>
  );
}
