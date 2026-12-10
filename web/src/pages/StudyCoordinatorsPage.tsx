import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, UserCog, UserMinus, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { StudyStatusBadge } from '../components/StudyStatusDialog';
import {
  isStudyId, studyCoordinatorsApi, StudyCoordinatorsApiError, type AdminStudySummary,
} from '../studies/studyCoordinatorsApi';
import type { User } from '../types';

type PendingAction = { kind: 'replace'; next: User } | { kind: 'remove' };

const errorMessage = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;
const isConflict = (reason: unknown) => reason instanceof StudyCoordinatorsApiError && reason.status === 409;
const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

/** RF01 / V1: o Administrador consulta, atribui, substitui e remove o Coordenador vigente de cada estudo. */
export function StudyCoordinatorsPage() {
  const { request } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const studyId = searchParams.get('estudo')?.trim() ?? '';

  const [studies, setStudies] = useState<AdminStudySummary[]>([]);
  const [studiesLoading, setStudiesLoading] = useState(true);
  const [studiesError, setStudiesError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');

  const [coordinators, setCoordinators] = useState<User[]>([]);
  const [coordinatorsLoading, setCoordinatorsLoading] = useState(true);
  const [coordinatorsError, setCoordinatorsError] = useState('');

  const [selectedId, setSelectedId] = useState('');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setCoordinatorsLoading(true);
    setCoordinatorsError('');
    studyCoordinatorsApi.listCoordinatorAccounts(request, controller.signal)
      .then(setCoordinators)
      .catch((reason) => { if (!controller.signal.aborted) setCoordinatorsError(errorMessage(reason, 'Não foi possível carregar os Coordenadores.')); })
      .finally(() => { if (!controller.signal.aborted) setCoordinatorsLoading(false); });
    return () => controller.abort();
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    setStudiesLoading(true);
    setStudiesError('');
    studyCoordinatorsApi.listStudies(request, controller.signal)
      .then(setStudies)
      .catch((reason) => { if (!controller.signal.aborted) setStudiesError(errorMessage(reason, 'Não foi possível carregar os estudos.')); })
      .finally(() => { if (!controller.signal.aborted) setStudiesLoading(false); });
    return () => controller.abort();
  }, [request, reloadKey]);

  useEffect(() => {
    setSelectedId('');
    setActionError('');
  }, [studyId]);

  const closeDialog = useCallback(() => {
    if (saving) return;
    setPending(null);
  }, [saving]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDialog(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, closeDialog]);

  const filteredStudies = useMemo(() => {
    const term = normalize(search.trim());
    return term ? studies.filter((study) => normalize(`${study.code} ${study.title}`).includes(term)) : studies;
  }, [studies, search]);

  const study = studies.find((entry) => entry.id === studyId) ?? null;
  const studyParamError = !studyId || studiesLoading || studiesError || study ? ''
    : isStudyId(studyId) ? 'Estudo não encontrado.' : 'Identificador de estudo inválido.';
  const current = study?.coordinator ?? null;
  // Vínculo de conta inativada é preservado até a intervenção do Administrador, mas a conta não volta ao seletor.
  const inactiveIds = useMemo(() => new Set(coordinators.filter((entry) => entry.status !== 'Ativo').map((entry) => entry.id)), [coordinators]);
  const options = coordinators.filter((entry) => entry.status === 'Ativo' && entry.id !== current?.id);
  const selected = options.find((entry) => entry.id === selectedId) ?? null;

  function selectStudy(id: string) {
    setNotice('');
    setSearchParams({ estudo: id });
  }

  function reload() {
    setNotice('');
    setActionError('');
    setReloadKey((key) => key + 1);
  }

  function requestAssign() {
    if (!selected) return setActionError('Selecione um Coordenador ativo.');
    setNotice('');
    setActionError('');
    if (current) setPending({ kind: 'replace', next: selected });
    else void runAction({ kind: 'replace', next: selected });
  }

  /** Envia o vínculo exibido como esperado; a API responde 409 se ele mudou desde o carregamento. */
  async function runAction(action: PendingAction) {
    if (!study || saving) return;
    const expected = study.coordinator;
    setSaving(true);
    setActionError('');
    try {
      const result = action.kind === 'remove'
        ? await studyCoordinatorsApi.remove(request, study.id, expected?.id ?? null)
        : await studyCoordinatorsApi.assign(request, study.id, action.next.id, expected?.id ?? null);
      setStudies((list) => list.map((entry) => entry.id === result.studyId ? { ...entry, coordinator: result.coordinator } : entry));
      setSelectedId('');
      setNotice(action.kind === 'remove'
        ? `${expected?.name ?? 'O Coordenador'} foi removido do estudo ${study.code}.`
        : expected ? `${expected.name} foi substituído por ${action.next.name} no estudo ${study.code}.` : `${action.next.name} foi atribuído ao estudo ${study.code}.`);
    } catch (reason) {
      setActionError(errorMessage(reason, 'Não foi possível alterar o vínculo.'));
      if (isConflict(reason)) {
        setSelectedId('');
        setReloadKey((key) => key + 1);
      }
    } finally {
      setPending(null);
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

        <section className="table-card coordinator-card" aria-busy={studiesLoading}>
          <div className="table-card-header coordinator-card-header">
            <div><h2>Estudos</h2><p>Selecione um estudo para gerenciar o Coordenador.</p></div>
            <button type="button" className="button button-outline" onClick={reload} disabled={studiesLoading || saving}><RefreshCw size={14} aria-hidden="true" /> Atualizar</button>
          </div>
          <div className="table-tools coordinator-tools">
            <label className="search-control coordinator-study-input"><Search size={16} /><span className="sr-only">Buscar por título ou código</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por título ou código" />
            </label>
          </div>
          <div className="table-scroll">
            <table className="users-table coordinator-studies-table">
              <thead><tr><th>Código</th><th>Título</th><th>Fase</th><th>Coordenador</th><th className="actions-heading">Ações</th></tr></thead>
              <tbody>
                {studiesLoading && <tr><td colSpan={5} className="table-message">Carregando estudos…</td></tr>}
                {!studiesLoading && studiesError && <tr><td colSpan={5} className="table-message"><span className="form-error" role="alert">{studiesError}</span></td></tr>}
                {!studiesLoading && !studiesError && filteredStudies.map((entry) => <tr key={entry.id} className={entry.id === studyId ? 'coordinator-row-selected' : undefined} aria-selected={entry.id === studyId}>
                  <td><strong>{entry.code}</strong></td>
                  <td className="coordinator-title-cell">{entry.title}</td>
                  <td><StudyStatusBadge status={entry.status} /></td>
                  <td>{entry.coordinator ? <>{entry.coordinator.name}{inactiveIds.has(entry.coordinator.id) && <InactiveTag />}</> : <span className="coordinator-empty">Sem coordenador</span>}</td>
                  <td><div className="row-actions"><button type="button" className="text-action edit-action" onClick={() => selectStudy(entry.id)} aria-label={`Gerenciar Coordenador do estudo ${entry.code}`}>Gerenciar</button></div></td>
                </tr>)}
                {!studiesLoading && !studiesError && filteredStudies.length === 0 && <tr><td colSpan={5} className="table-message">{studies.length ? 'Nenhum estudo corresponde à busca.' : 'Nenhum estudo cadastrado.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="table-footer"><span>Exibindo {filteredStudies.length} de {studies.length} estudos</span><span>Somente Administradores gerenciam os vínculos.</span></footer>
        </section>

        {studyParamError && <p className="form-error coordinator-message" role="alert">{studyParamError}</p>}

        {study && <section className="table-card coordinator-card" aria-label="Coordenador do estudo">
          <div className="table-card-header"><div><h2>{study.code} · {study.title}</h2><p><StudyStatusBadge status={study.status} /></p></div></div>
          <div className="coordinator-body">
            <div className="coordinator-current">
              <span className="eyebrow">COORDENADOR ATUAL</span>
              {current
                ? <div className="user-cell"><div className="avatar">{getInitials(current.name)}</div><div><strong>{current.name}</strong>{inactiveIds.has(current.id) && <InactiveTag />}<p>{current.email}</p>{inactiveIds.has(current.id) && <p className="form-error">Conta inativa: o vínculo continua registrado. Substitua ou remova o Coordenador.</p>}</div></div>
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
                {current && <button type="button" className="button button-outline" onClick={() => { setNotice(''); setActionError(''); setPending({ kind: 'remove' }); }} disabled={saving}><UserMinus size={15} aria-hidden="true" />Remover</button>}
              </div>
              {coordinatorsError && <p className="form-error" role="alert">{coordinatorsError}</p>}
            </div>
          </div>
        </section>}
        {actionError && <p className="form-error coordinator-message" role="alert">{actionError}</p>}
      </div>

      {pending && study && <div className="modal-backdrop delete-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDialog(); }}>
        <section className="delete-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="coordinator-confirm-title" aria-describedby="coordinator-confirm-description">
          <header className="delete-confirm-header">
            <div className="delete-confirm-icon">{pending.kind === 'remove' ? <UserMinus size={19} aria-hidden="true" /> : <UserCog size={19} aria-hidden="true" />}</div>
            <h2 id="coordinator-confirm-title">{pending.kind === 'remove' ? 'Remover Coordenador?' : 'Substituir Coordenador?'}</h2>
          </header>
          <p id="coordinator-confirm-description" className="delete-confirm-description">
            {pending.kind === 'remove'
              ? <><strong>{current?.name}</strong> perderá o acesso ao estudo {study.code} — {study.title}. Os registros históricos e os vínculos com outros estudos serão preservados.</>
              : <><strong>{current?.name}</strong> será substituído por <strong>{pending.next.name}</strong> no estudo {study.code} — {study.title}. Os vínculos com outros estudos serão preservados.</>}
          </p>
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

function InactiveTag() {
  return <span className="status-pill status-inativo coordinator-inactive-tag"><span />Inativo</span>;
}
