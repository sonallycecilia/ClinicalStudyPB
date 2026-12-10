import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { RefreshCw, Search, UserCog, UserMinus, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import {
  isStudyId, studyCoordinatorsApi, StudyCoordinatorsApiError,
  type CoordinatorSummary, type StudyCoordinatorAssignment,
} from '../studies/studyCoordinatorsApi';
import type { User } from '../types';

type PendingAction = { kind: 'replace'; next: User } | { kind: 'remove' };

const errorMessage = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;
const isConflict = (reason: unknown) => reason instanceof StudyCoordinatorsApiError && reason.status === 409;
const STALE_MESSAGE = 'O Coordenador deste estudo foi alterado por outra pessoa. Os dados foram atualizados; revise antes de continuar.';

/** RF01 / V1: o Administrador consulta, atribui, substitui e remove o Coordenador vigente de um estudo. */
export function StudyCoordinatorsPage() {
  const { request } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const studyId = searchParams.get('estudo')?.trim() ?? '';
  const [studyInput, setStudyInput] = useState(studyId);
  const [inputError, setInputError] = useState('');

  const [coordinators, setCoordinators] = useState<User[]>([]);
  const [coordinatorsLoading, setCoordinatorsLoading] = useState(true);
  const [coordinatorsError, setCoordinatorsError] = useState('');

  const [assignment, setAssignment] = useState<StudyCoordinatorAssignment | null>(null);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedId, setSelectedId] = useState('');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setCoordinatorsLoading(true);
    setCoordinatorsError('');
    studyCoordinatorsApi.listActiveCoordinators(request, controller.signal)
      .then(setCoordinators)
      .catch((reason) => { if (!controller.signal.aborted) setCoordinatorsError(errorMessage(reason, 'Não foi possível carregar os Coordenadores.')); })
      .finally(() => { if (!controller.signal.aborted) setCoordinatorsLoading(false); });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    setStudyInput(studyId);
    setSelectedId('');
    setActionError('');
  }, [studyId]);

  useEffect(() => {
    setAssignment(null);
    if (!studyId) return;
    if (!isStudyId(studyId)) {
      setAssignmentError('Identificador de estudo inválido. Informe um UUID.');
      return;
    }
    const controller = new AbortController();
    setAssignmentLoading(true);
    setAssignmentError('');
    studyCoordinatorsApi.get(request, studyId, controller.signal)
      .then(setAssignment)
      .catch((reason) => { if (!controller.signal.aborted) setAssignmentError(errorMessage(reason, 'Não foi possível consultar o estudo.')); })
      .finally(() => { if (!controller.signal.aborted) setAssignmentLoading(false); });
    return () => controller.abort();
  }, [request, studyId, reloadKey]);

  const closeDialog = useCallback(() => {
    if (saving) return;
    setPending(null);
    setActionError('');
  }, [saving]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDialog(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, closeDialog]);

  function submitStudy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = studyInput.trim();
    if (!isStudyId(value)) return setInputError('Informe o identificador (UUID) do estudo.');
    setInputError('');
    setNotice('');
    if (value === studyId) setReloadKey((key) => key + 1);
    else setSearchParams({ estudo: value });
  }

  const current = assignment?.coordinator ?? null;
  const options = coordinators.filter((entry) => entry.id !== current?.id);
  const selected = options.find((entry) => entry.id === selectedId) ?? null;

  function requestAssign() {
    if (!selected) return setActionError('Selecione um Coordenador ativo.');
    setNotice('');
    setActionError('');
    if (current) setPending({ kind: 'replace', next: selected });
    else void runAction({ kind: 'replace', next: selected });
  }

  function requestRemove() {
    setNotice('');
    setActionError('');
    setPending({ kind: 'remove' });
  }

  /** Antes de gravar, confere se o vínculo exibido ainda é o vigente, evitando substituições silenciosas. */
  async function runAction(action: PendingAction) {
    if (!assignment || saving) return;
    const expected: CoordinatorSummary | null = assignment.coordinator;
    setSaving(true);
    setActionError('');
    try {
      const latest = await studyCoordinatorsApi.get(request, assignment.studyId);
      if ((latest.coordinator?.id ?? null) !== (expected?.id ?? null)) {
        setAssignment(latest);
        setSelectedId('');
        setPending(null);
        setActionError(STALE_MESSAGE);
        return;
      }
      const result = action.kind === 'remove'
        ? await studyCoordinatorsApi.remove(request, assignment.studyId)
        : await studyCoordinatorsApi.assign(request, assignment.studyId, action.next.id);
      setAssignment(result);
      setSelectedId('');
      setPending(null);
      setNotice(action.kind === 'remove'
        ? `${expected?.name ?? 'O Coordenador'} foi removido do estudo.`
        : expected ? `${expected.name} foi substituído por ${action.next.name}.` : `${action.next.name} foi atribuído ao estudo.`);
    } catch (reason) {
      setPending(null);
      setActionError(errorMessage(reason, 'Não foi possível alterar o vínculo.'));
      if (isConflict(reason)) setReloadKey((key) => key + 1);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-wrap users-page study-coordinators-page">
      <section className="page-heading users-heading">
        <div><p className="eyebrow">CLINICALSTUDYPB / ADMINISTRAÇÃO</p><h1>Coordenadores dos estudos</h1><p>Cada estudo tem no máximo um Coordenador vigente; um Coordenador pode atuar em vários estudos.</p></div>
      </section>
      <div className="page-content-offset">
        {notice && <div className="notice" role="status"><span>{notice}</span><button type="button" aria-label="Fechar aviso" onClick={() => setNotice('')}><X size={15} /></button></div>}
        <section className="table-card coordinator-card">
          <div className="table-card-header"><div><h2>Consultar estudo</h2><p>A API ainda não oferece a listagem de estudos ao Administrador. Informe o identificador do estudo.</p></div></div>
          <form className="table-tools coordinator-tools" onSubmit={submitStudy} noValidate>
            <label className="search-control coordinator-study-input"><Search size={16} /><span className="sr-only">Identificador do estudo</span>
              <input value={studyInput} onChange={(event) => { setStudyInput(event.target.value); setInputError(''); }} placeholder="Identificador do estudo (UUID)" aria-invalid={inputError ? true : undefined} />
            </label>
            <button className="button button-primary" type="submit" disabled={assignmentLoading}>Consultar</button>
          </form>
          {inputError && <p className="form-error coordinator-message" role="alert">{inputError}</p>}
        </section>

        {studyId && <section className="table-card coordinator-card" aria-label="Coordenador do estudo" aria-busy={assignmentLoading}>
          <div className="table-card-header coordinator-card-header">
            <div><h2>Coordenador do estudo</h2><p>Estudo {studyId}</p></div>
            <button type="button" className="button button-outline" onClick={() => { setNotice(''); setActionError(''); setReloadKey((key) => key + 1); }} disabled={assignmentLoading || saving}><RefreshCw size={14} aria-hidden="true" /> Atualizar</button>
          </div>
          {assignmentLoading && <p className="table-message coordinator-message" role="status">Carregando vínculo…</p>}
          {!assignmentLoading && assignmentError && <p className="form-error coordinator-message" role="alert">{assignmentError}</p>}
          {!assignmentLoading && !assignmentError && assignment && <div className="coordinator-body">
            <div className="coordinator-current">
              <span className="eyebrow">COORDENADOR ATUAL</span>
              {current
                ? <div className="user-cell"><div className="avatar">{getInitials(current.name)}</div><div><strong>{current.name}</strong><p>{current.email}</p></div></div>
                : <p className="coordinator-empty">Sem coordenador</p>}
            </div>
            <div className="coordinator-actions">
              <label className="form-field"><span>{current ? 'Substituir por' : 'Atribuir Coordenador'}</span>
                <select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setActionError(''); }} disabled={coordinatorsLoading || saving || options.length === 0}>
                  <option value="">{coordinatorsLoading ? 'Carregando Coordenadores…' : options.length ? 'Selecione um Coordenador ativo' : 'Nenhum Coordenador ativo disponível'}</option>
                  {options.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} — {entry.email}</option>)}
                </select>
              </label>
              <div className="row-actions">
                <button type="button" className="button button-primary" onClick={requestAssign} disabled={!selected || saving}><UserCog size={15} aria-hidden="true" />{saving && !pending ? 'Salvando…' : current ? 'Substituir' : 'Atribuir'}</button>
                {current && <button type="button" className="button button-outline" onClick={requestRemove} disabled={saving}><UserMinus size={15} aria-hidden="true" />Remover</button>}
              </div>
              {coordinatorsError && <p className="form-error" role="alert">{coordinatorsError}</p>}
            </div>
          </div>}
          {actionError && !pending && <p className="form-error coordinator-message" role="alert">{actionError}</p>}
        </section>}
      </div>

      {pending && assignment && <div className="modal-backdrop delete-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
        <section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="coordinator-confirm-title" aria-describedby="coordinator-confirm-description">
          <header className="delete-confirm-header">
            <div className="delete-confirm-icon">{pending.kind === 'remove' ? <UserMinus size={19} aria-hidden="true" /> : <UserCog size={19} aria-hidden="true" />}</div>
            <h2 id="coordinator-confirm-title">{pending.kind === 'remove' ? 'Remover Coordenador?' : 'Substituir Coordenador?'}</h2>
          </header>
          <p id="coordinator-confirm-description" className="delete-confirm-description">
            {pending.kind === 'remove'
              ? <><strong>{current?.name}</strong> perderá o acesso ao estudo {assignment.studyId}. Os registros históricos e os vínculos com outros estudos serão preservados.</>
              : <><strong>{current?.name}</strong> será substituído por <strong>{pending.next.name}</strong> no estudo {assignment.studyId}. Os vínculos com outros estudos serão preservados.</>}
          </p>
          {actionError && <p className="form-error delete-confirm-error" role="alert">{actionError}</p>}
          <footer className="delete-confirm-actions">
            <button className="button button-outline" type="button" onClick={closeDialog} disabled={saving}>Cancelar</button>
            <button className={`button ${pending.kind === 'remove' ? 'button-danger' : 'button-primary'}`} type="button" onClick={() => void runAction(pending)} disabled={saving}>
              {saving ? 'Salvando…' : pending.kind === 'remove' ? 'Remover Coordenador' : 'Confirmar substituição'}
            </button>
          </footer>
        </section>
      </div>}
    </div>
  );
}

function getInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('');
}
