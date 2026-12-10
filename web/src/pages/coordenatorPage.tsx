import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CandidateForm } from '../candidates/CandidateForm';
import { CandidateEligibilityForm } from '../candidates/CandidateEligibilityForm';
import { CandidateConsentForm } from '../candidates/CandidateConsentForm';
import { CandidateSummary } from '../candidates/CandidateSummary';
import { CandidateInclusionForm } from '../candidates/CandidateInclusionForm';
import { useCandidateConsent } from '../candidates/useCandidateConsent';
import { useCandidateEligibilityCriteria } from '../candidates/useCandidateEligibilityCriteria';
import { useRecruitmentStudies } from '../candidates/useRecruitmentStudies';
import { useCandidateAccounts } from '../candidates/useCandidateAccounts';
import { candidatesApi, CANDIDATE_STATUSES, isLegacyCandidate, LEGACY_CANDIDATE_MESSAGE, type Candidate, type CandidateConsent, type CandidateEligibilityAssessment, type CandidateInclusion, type CandidateStatus } from '../candidates/candidatesApi';
import { useAuth } from '../auth/AuthContext';
import { IndicatorsPanel } from '../monitoring/IndicatorsPanel';
import { PendingRequestsPreview, RequestsPanel } from '../monitoring/RequestsPanel';
import { ReportView } from '../monitoring/ReportView';
import { resolveStudyId, StudyPicker } from '../monitoring/StudyPicker';
import { useMonitoringStudies } from '../monitoring/useMonitoringStudies';
import { ParticipantFlowSelector, useParticipantFlow } from '../participants/ParticipantFlowSelector';
import { useStudyCandidates, type StudyCandidatesState } from '../candidates/useStudyCandidates';
import { useCandidateListStudies } from '../candidates/useCandidateListStudies';
import type { CandidateStudiesState } from '../candidates/CandidateForm';
import { ACCESS_REVOKED_MESSAGE, isAccessDenied, useAccessRevocation } from '../monitoring/useAccessRevocation';
import { isStudyWritable, useFollowUpStudies, type FollowUpStudy } from '../participants/followUpStudies';
import { visitsApi } from '../studies/visitsApi';
import { ScheduleVisitForm } from '../visits/ScheduleVisitForm';
import { formatScheduledAt, SCHEDULED_VISIT_STATUSES, scheduledVisitsApi, type IncludedParticipant, type RegisterWithdrawalInput, type ScheduledVisit, type ScheduledVisitStatus } from '../visits/scheduledVisitsApi';
import { useScheduledVisits } from '../visits/useScheduledVisits';
import { useUpcomingVisits, type UpcomingVisit } from '../visits/useUpcomingVisits';
import { VisitStatusForm } from '../visits/VisitStatusForm';
import { VisitResultsPanel } from '../visits/VisitResultsPanel';
import { ParticipantHistoryPanel } from '../visits/ParticipantHistoryPanel';
import {
  ChevronDown,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

type RequestStatus = 'Pendente' | 'Aprovada' | 'Recusada';

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase() ?? '').join('');
}

function StatusBadge({ status }: { status: CandidateStatus | RequestStatus | ScheduledVisitStatus }) {
  const tone = status === 'Incluído' || status === 'Elegível' || status === 'Aprovada' || status === 'Realizada'
    ? 'success'
    : status === 'Novo' || status === 'Em avaliação' || status === 'Pendente' || status === 'Agendada'
      ? 'warning'
      : status === 'Recusada' || status === 'Inelegível' || status === 'Ausente'
        ? 'danger'
        : 'muted';
  return <span className={`status-pill coord-status coord-status-${tone}`}><span />{status}</span>;
}

function PageHeader({ title, action, onAction }: { title: string; action: string; onAction: () => void }) {
  return (
    <div className="coord-page-heading">
      <h1>{title}</h1>
      <button type="button" className="button button-primary coord-primary-button" onClick={onAction}><Plus size={13} /> {action}</button>
    </div>
  );
}

function StatCards({ items }: { items: { title: string; value: string; note?: string }[] }) {
  return <section className={`coord-stat-grid coord-stat-grid-${items.length}`} aria-label="Indicadores">{items.map((item) => (
    <article className="study-stat-card coord-stat-card" key={item.title}><span>{item.title}</span><div><strong>{item.value}</strong>{item.note && <small>{item.note}</small>}</div></article>
  ))}</section>;
}

function SearchField({ value, onChange, placeholder = 'Buscar por nome...' }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="study-search coord-search"><Search size={12} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

function FilterSelect({ value, onChange, options, label, disabled = false, describedBy }: { value: string; onChange: (value: string) => void; options: (string | { value: string; label: string })[]; label: string; disabled?: boolean; describedBy?: string }) {
  return <label className={`study-filter coord-filter${disabled ? ' coord-filter-disabled' : ''}`}><span className="sr-only">{label}</span><select value={value} disabled={disabled} aria-describedby={describedBy} onChange={(event) => onChange(event.target.value)}>{options.map((option) => typeof option === 'string'
    ? <option key={option}>{option}</option>
    : <option key={option.value} value={option.value}>{option.label}</option>)}</select><ChevronDown size={11} /></label>;
}

function PersonCell({ name, initials: badge }: { name: string; initials: string }) {
  return <div className="user-cell coord-person"><span className="avatar coord-avatar">{badge}</span><strong>{name}</strong></div>;
}

function EmptyRow({ columns, message }: { columns: number; message: ReactNode }) {
  return <tr><td colSpan={columns} className="coord-empty-row">{message}</td></tr>;
}

function Modal({ title, description, onClose, children, wide = false }: { title: string; description?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLButtonElement>('button[aria-label="Fechar"]')?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      } else if (event.key === 'Tab' && dialog) {
        const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
          .filter((element) => !element.matches(':disabled') && element.tabIndex >= 0);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    dialog?.addEventListener('keydown', handleKeyDown);
    return () => {
      dialog?.removeEventListener('keydown', handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [title]);

  return <div className="modal-backdrop coord-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialogRef} className={`user-modal coord-modal${wide ? ' coord-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <header className="coord-modal-header"><div><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</div><button type="button" className="icon-button coord-icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></header>
      {children}
    </section>
  </div>;
}

function CandidateRegistrationModal({ onClose, onCreated }: { onClose: () => void; onCreated: (studyId: string) => void }) {
  const studies = useRecruitmentStudies();
  const accounts = useCandidateAccounts();
  const { request } = useAuth();
  const submitting = useRef(false);
  const close = () => { if (!submitting.current) onClose(); };

  return <Modal title="Cadastrar candidato" description="Informe os dados do candidato e selecione o estudo de interesse." onClose={close}>
    <CandidateForm studies={studies} accounts={accounts} onCancel={close} onSubmit={async (input) => {
      // Impede fechar e reabrir outro formulário enquanto o cadastro está em andamento.
      submitting.current = true;
      try {
        await candidatesApi.create(request, input);
        onCreated(input.id_estudo);
      } finally {
        submitting.current = false;
      }
    }} />
  </Modal>;
}

function CandidateEligibilitySection({ candidate, onBack, onRegistered, onSaved, onBusyChange }: { candidate: Candidate; onBack: () => void; onRegistered: (assessment: CandidateEligibilityAssessment) => void; onSaved: (assessment: CandidateEligibilityAssessment) => void; onBusyChange: (busy: boolean) => void }) {
  const criteria = useCandidateEligibilityCriteria(candidate.studyId, candidate.id);
  return <CandidateEligibilityForm key={`${candidate.studyId}:${candidate.id}`} candidate={candidate} state={criteria.state} onRetry={criteria.reload} onCancel={onBack} onRegistered={onRegistered} onSaved={onSaved} onBusyChange={onBusyChange} />;
}

function CandidateConsentSection({ candidate, onBack, onBusyChange, onRegistered }: { candidate: Candidate; onBack: () => void; onBusyChange: (busy: boolean) => void; onRegistered: (consent: CandidateConsent) => void }) {
  const { request, user } = useAuth();
  const consent = useCandidateConsent(candidate.studyId, candidate.id);
  return <CandidateConsentForm key={`${candidate.studyId}:${candidate.id}`} candidate={candidate} state={consent.state} onRetry={consent.reload} onCancel={onBack} currentUser={user} onBusyChange={onBusyChange} onRegistered={onRegistered} onRegister={(input, signal) => candidatesApi.registerConsent(request, candidate.studyId, candidate.id, input, signal)} />;
}

function CandidateDetailsModal({ candidate, onClose, onRegistered, onIncluded }: { candidate: Candidate; onClose: () => void; onRegistered: (assessment: CandidateEligibilityAssessment) => void; onIncluded: (inclusion: CandidateInclusion) => void }) {
  const { request } = useAuth();
  const [view, setView] = useState<'details' | 'eligibility' | 'consent' | 'inclusion'>('details');
  const [consentSuccess, setConsentSuccess] = useState<CandidateConsent | null>(null);
  const [eligibilitySuccess, setEligibilitySuccess] = useState<CandidateEligibilityAssessment | null>(null);
  const [inclusionSuccess, setInclusionSuccess] = useState<CandidateInclusion | null>(null);
  const submitting = useRef(false);
  const evaluating = view === 'eligibility';
  // D10: o legado continua consultável, mas as etapas que dependem de conta ficam bloqueadas.
  const legacy = isLegacyCandidate(candidate);
  const legacyBlock = legacy ? { disabled: true, 'aria-describedby': 'candidate-legacy-notice' } : {};
  useEffect(() => {
    if (!consentSuccess) return;
    const timer = window.setTimeout(() => setConsentSuccess(null), 6000);
    return () => window.clearTimeout(timer);
  }, [consentSuccess]);
  useEffect(() => {
    if (!eligibilitySuccess) return;
    const timer = window.setTimeout(() => setEligibilitySuccess(null), 6000);
    return () => window.clearTimeout(timer);
  }, [eligibilitySuccess]);
  useEffect(() => {
    if (!inclusionSuccess) return;
    const timer = window.setTimeout(() => setInclusionSuccess(null), 6000);
    return () => window.clearTimeout(timer);
  }, [inclusionSuccess]);
  return <Modal title={evaluating ? 'Avaliar elegibilidade' : view === 'consent' ? 'Registrar consentimento' : view === 'inclusion' ? 'Incluir participante' : 'Detalhes do candidato'} onClose={() => { if (!submitting.current) onClose(); }} wide={view !== 'details'}>
    {view === 'details' && consentSuccess && <div className="notice" role="status"><span>Consentimento simulado registrado com sucesso!</span><button type="button" className="icon-button" aria-label="Fechar confirmação de consentimento" onClick={() => setConsentSuccess(null)}><X size={16} aria-hidden="true" /></button></div>}
    {view === 'details' && eligibilitySuccess && <div className="notice" role="status"><span>Avaliação registrada com sucesso!</span><button type="button" className="icon-button" aria-label="Fechar confirmação de avaliação" onClick={() => setEligibilitySuccess(null)}><X size={16} aria-hidden="true" /></button></div>}
    {view === 'details' && inclusionSuccess && <div className="notice" role="status"><div><strong>Participante incluído com sucesso!</strong> <span data-testid="inclusion-slots">Vagas ocupadas: {inclusionSuccess.participantsLinked} de {inclusionSuccess.participantLimit}{inclusionSuccess.participantsLinked >= inclusionSuccess.participantLimit ? ' — a última vaga do estudo foi preenchida.' : '.'}</span></div><button type="button" className="icon-button" aria-label="Fechar confirmação de inclusão" onClick={() => setInclusionSuccess(null)}><X size={16} aria-hidden="true" /></button></div>}
    {(view === 'details' || evaluating) && <CandidateSummary candidate={candidate} status={<StatusBadge status={candidate.status} />} enrollmentDate={view === 'details' ? candidate.enrollmentDate : undefined} />}
    {view === 'details' && legacy && <p id="candidate-legacy-notice" role="status" className="coord-help-copy">{LEGACY_CANDIDATE_MESSAGE}</p>}
    {evaluating ? <CandidateEligibilitySection candidate={candidate} onBack={() => setView('details')} onRegistered={onRegistered} onSaved={(assessment) => { setEligibilitySuccess(assessment); setView('details'); }} onBusyChange={(busy) => { submitting.current = busy; }} /> : view === 'consent' ? <CandidateConsentSection candidate={candidate} onBack={() => setView('details')} onBusyChange={(busy) => { submitting.current = busy; }} onRegistered={(consent) => { setConsentSuccess(consent); setView('details'); }} /> : view === 'inclusion' ? <CandidateInclusionForm candidate={candidate} onCancel={() => setView('details')} onBusyChange={(busy) => { submitting.current = busy; }} onInclude={(studyId, candidateId, signal) => candidatesApi.include(request, studyId, candidateId, signal)} onIncluded={(inclusion) => { onIncluded(inclusion); setInclusionSuccess(inclusion); setView('details'); }} /> : <div className="modal-actions coord-modal-actions">
      <button type="button" className="button button-primary" {...legacyBlock} onClick={() => setView('eligibility')}>Avaliar elegibilidade</button>
      <button type="button" className="button button-outline" {...legacyBlock} onClick={() => setView('consent')}>Registrar consentimento</button>
      <button type="button" className="button button-outline coord-inclusion-action" {...legacyBlock} disabled={legacy || candidate.status === 'Incluído'} onClick={() => setView('inclusion')}>Incluir participante</button>
    </div>}
  </Modal>;
}

const ALL_STUDIES = '';

/** Seis indicadores do estudo escolhido e resumo dos pedidos pendentes (RF21, RF19/RF20). */
function DashboardMonitoring() {
  const studies = useMonitoringStudies();
  const [chosen, setChosen] = useState('');
  const studyId = resolveStudyId(studies.state, chosen);
  // Vínculo revogado com a sessão aberta: descarta a escolha e atualiza a lista de estudos autorizados.
  const revoked = useCallback(() => { setChosen(''); studies.reload(); }, [studies.reload]);
  return <section className="coord-panel monitoring-dashboard" aria-label="Acompanhamento do estudo">
    <StudyPicker studies={studies.state} value={studyId} onChange={setChosen} onRetry={studies.reload} />
    <IndicatorsPanel studyId={studyId} onAccessDenied={revoked} />
    {studyId && <PendingRequestsPreview studyId={studyId} />}
  </section>;
}

export function CoordinatorDashboardPage() {
  // Próximas visitas dos estudos que ainda recebem agendamentos: recrutamento e execução.
  const studies = useSchedulableStudies();
  const options = studies.status === 'ready' ? studies.options : null;
  const upcoming = useUpcomingVisits(options);
  const [search, setSearch] = useState('');
  const [studyFilter, setStudyFilter] = useState(ALL_STUDIES);
  // A visita aberta fica guardada à parte: recarregar o painel não fecha o formulário nem apaga o erro exibido.
  const [activeVisit, setActiveVisit] = useState<UpcomingVisit | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [lastScheduled, setLastScheduled] = useState<ScheduledVisit | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const closeSchedule = useCallback(() => setShowNew(false), []);
  const ready = upcoming.state.status === 'ready' ? upcoming.state : null;
  const visibleVisits = (ready?.visits ?? []).filter((visit) => visit.participantName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    && (studyFilter === ALL_STUDIES || visit.studyId === studyFilter));
  const count = (value: number | undefined) => value === undefined ? '—' : String(value).padStart(2, '0');

  let feedback: ReactNode;
  if (studies.status === 'loading' || upcoming.state.status === 'loading' || upcoming.state.status === 'idle' && studies.status === 'ready') feedback = <span role="status">Consultando próximas visitas…</span>;
  else if (studies.status === 'error') feedback = <span role="alert">Não foi possível carregar os estudos. Recarregue a página para tentar novamente.</span>;
  else if (studies.status === 'unavailable') feedback = <span role="alert">{studies.message}</span>;
  else if (options?.length === 0) feedback = <span role="status">Nenhum estudo em recrutamento ou em execução disponível para consultar visitas.</span>;
  else if (upcoming.state.status === 'error') feedback = <div role="alert"><p>{upcoming.state.message}</p><button type="button" className="button button-outline coord-secondary-button" onClick={upcoming.reload}>Tentar novamente</button></div>;
  else feedback = <span role="status">{ready?.visits.length ? 'Nenhuma visita encontrada para os filtros selecionados.' : 'Nenhuma visita agendada a partir de agora.'}</span>;

  return <div className="coord-page coord-dashboard-page">
    <PageHeader title="Coordenar Estudos Clínicos" action="Novo registro" onAction={() => { setLastScheduled(null); setNotice(null); setShowNew(true); }} />
    {lastScheduled && <ScheduledVisitNotice visit={lastScheduled} onClose={() => setLastScheduled(null)} />}
    {notice && <div role="status" className="notice"><span>{notice}</span><button type="button" aria-label="Fechar notificação" onClick={() => setNotice(null)}><X size={15} aria-hidden="true" /></button></div>}
    <div className="page-content-offset">
    <DashboardMonitoring />
    <StatCards items={[
      { title: 'Participantes ativos', value: count(ready?.activeParticipants) },
      { title: 'Visitas nos próximos 7 dias', value: count(ready?.nextSevenDays) },
    ]} />
    <section className="table-card coord-panel coord-upcoming-panel">
      <div className="study-list-heading coord-panel-heading"><h2>Próximas visitas</h2><div className="study-list-tools coord-table-tools">
        <SearchField value={search} onChange={setSearch} placeholder="Buscar participante..." />
        <FilterSelect value={studyFilter} onChange={setStudyFilter} label="Filtrar por estudo" disabled={!options?.length} describedBy="dashboard-study-help"
          options={[{ value: ALL_STUDIES, label: 'Todos os estudos' }, ...(options ?? []).map((study) => ({ value: study.id, label: study.title }))]} />
        <button type="button" className="icon-button coord-refresh-button" aria-label="Atualizar próximas visitas" title="Atualizar próximas visitas" disabled={!options?.length || upcoming.state.status === 'loading'} onClick={upcoming.reload}><RefreshCw className="coord-refresh-icon" size={16} aria-hidden="true" /></button>
      </div></div>
      <p id="dashboard-study-help" className="coord-help-copy">Visitas agendadas a partir de agora nos estudos em recrutamento e em execução.</p>
      <div className="table-scroll coord-table-scroll"><table className="users-table coord-table coord-dashboard-table" aria-label="Próximas visitas" aria-busy={upcoming.state.status === 'loading'}><thead><tr><th>Participante</th><th>Estudo</th><th>Data / horário</th><th>Situação</th><th className="coord-th-actions">Ações</th></tr></thead><tbody>
        {visibleVisits.length ? visibleVisits.map((visit) => <tr key={visit.id}>
          <td><PersonCell name={visit.participantName} initials={initials(visit.participantName)} /></td>
          <td>{visit.studyTitle}<small className="coord-cell-note">{`${visit.plannedVisitOrder}. ${visit.plannedVisitName}`}</small></td>
          <td><time dateTime={visit.scheduledAt}>{formatScheduledAt(visit.scheduledAt)}</time></td>
          <td><StatusBadge status={visit.status} /></td>
          <td><div className="coord-row-actions"><button type="button" className="coord-text-action" onClick={() => { setNotice(null); setActiveVisit(visit); }}>Atualizar situação</button></div></td>
        </tr>) : <EmptyRow columns={5} message={feedback} />}
      </tbody></table></div>
    </section>
    </div>
    {showNew && <ScheduleVisitModal onClose={closeSchedule} onScheduled={(visit) => { setShowNew(false); setLastScheduled(visit); upcoming.reload(); }} />}
    {activeVisit && <VisitStatusModal key={activeVisit.id} visit={activeVisit} onClose={() => setActiveVisit(null)} onStale={upcoming.reload} onUpdated={(visit) => {
      setActiveVisit(null);
      setLastScheduled(null);
      setNotice(`Situação atualizada para “${visit.status}”: ${visit.participantName} · ${visit.plannedVisitName}.`);
      // A visita deixa de ser "próxima" ao sair de Agendada; o painel é consultado de novo na API.
      upcoming.reload();
    }} />}
  </div>;
}

function candidateDate(value: string) {
  // Preserva a data de calendário enviada pelo servidor, inclusive em timestamps do PostgreSQL.
  return value.slice(0, 10).split('-').reverse().join('/');
}

function CandidatesTable({ state, search, statusFilter, onOpen, onRetry, allStudies }: {
  state: StudyCandidatesState;
  search: string;
  statusFilter: string;
  onOpen: (candidate: Candidate) => void;
  onRetry: () => void;
  allStudies: boolean;
}) {
  const visible = state.status === 'ready' ? state.candidates.filter((candidate) =>
    candidate.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    && (statusFilter === 'Todos os status' || candidate.status === statusFilter)) : [];
  let feedback: ReactNode;
  if (state.status === 'loading') feedback = <span role="status">Consultando candidatos…</span>;
  else if (state.status === 'error') feedback = <div role="alert"><p>{state.message}</p><button type="button" className="button button-outline coord-secondary-button" onClick={onRetry}>Tentar novamente</button></div>;
  else if (state.status === 'idle') feedback = <span role="status">Aguardando a consulta dos estudos autorizados.</span>;
  else feedback = <span role="status">{state.failures?.length ? 'Nenhum candidato encontrado nos estudos consultados com sucesso. A lista está incompleta.' : state.candidates.length === 0
    ? allStudies ? 'Nenhum candidato cadastrado nos estudos autorizados.' : 'O estudo selecionado não possui candidatos cadastrados.'
    : 'Nenhum candidato encontrado para os filtros selecionados.'}</span>;

  return <div className="table-scroll coord-table-scroll"><table className="users-table coord-table coord-candidates-table" aria-label="Candidatos do estudo" aria-busy={state.status === 'loading'}><thead><tr><th>Pessoa</th><th>Estudo de interesse</th><th>Data de inscrição</th><th>Status</th><th className="coord-candidate-actions">Ações</th></tr></thead><tbody>
    {visible.length ? visible.map((candidate) => <tr key={`${candidate.studyId}:${candidate.id}`}><td><PersonCell name={candidate.name} initials={initials(candidate.name)} />{isLegacyCandidate(candidate) && <small className="coord-cell-note">Legado sem conta · somente consulta</small>}</td><td>{candidate.studyTitle}</td><td>{candidateDate(candidate.enrollmentDate)}</td><td><StatusBadge status={candidate.status} /></td><td className="coord-candidate-actions"><div className="coord-row-actions"><button type="button" className="coord-text-action" onClick={() => onOpen(candidate)}>Detalhes</button></div></td></tr>) : <EmptyRow columns={5} message={feedback} />}
  </tbody></table></div>;
}

export function CoordinatorCandidatesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [showNew, setShowNew] = useState(false);
  const closeRegistration = useCallback(() => setShowNew(false), []);
  const [search, setSearch] = useState('');
  const selectedStudyId = params.get('studyId') ?? '';
  const [notice, setNotice] = useState(Boolean(location.state?.candidateCreated));
  const [statusFilter, setStatusFilter] = useState('Todos os status');
  const [activeCandidate, setActiveCandidate] = useState<Candidate | null>(null);
  const studies = useCandidateListStudies();
  const options = studies.state.status === 'ready' ? studies.state.options : [];
  const studyId = options.some((study) => study.id === selectedStudyId) ? selectedStudyId : '';
  const candidates = useStudyCandidates(studies.state.status === 'ready' ? studyId ? [studyId] : options.map((study) => study.id) : null);
  const setStudyId = (id: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (id) next.set('studyId', id);
    else next.delete('studyId');
    return next;
  });
  useEffect(() => {
    if (studies.state.status === 'ready' && selectedStudyId && !options.some((study) => study.id === selectedStudyId)) {
      setParams((current) => { const next = new URLSearchParams(current); next.delete('studyId'); return next; }, { replace: true });
    }
  }, [studies.state, options, selectedStudyId, setParams]);
  useEffect(() => {
    setActiveCandidate(null);
  }, [selectedStudyId]);
  useEffect(() => {
    if (location.state?.candidateCreated) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [location, navigate]);
  const tableState: StudyCandidatesState = candidates.state.status === 'ready'
    ? { ...candidates.state, candidates: candidates.state.candidates.map((candidate) => ({
      ...candidate, studyTitle: options.find((study) => study.id === candidate.studyId)?.title ?? '',
    })) } : studies.state.status === 'loading' ? { status: 'loading' } : candidates.state;
  const studiesLoading = studies.state.status === 'loading';
  const studyPlaceholder = studies.state.status === 'loading' ? 'Carregando estudos…'
    : studies.state.status === 'error' ? 'Falha ao carregar estudos'
      : options.length === 0 ? 'Nenhum estudo disponível' : 'Todos os estudos';

  return <div className="coord-page coord-candidates-page">
    <PageHeader title="Candidatos e participantes" action="Novo candidato" onAction={() => setShowNew(true)} />
    {notice && <div role="status" className="notice">Candidato cadastrado com sucesso!<button type="button" aria-label="Fechar notificação" onClick={() => setNotice(false)}><X size={15} /></button></div>}
    {showNew && <CandidateRegistrationModal onClose={closeRegistration} onCreated={() => {
      setShowNew(false);
      setNotice(true);
      candidates.reload();
    }} />}
    <div className="page-content-offset">
    <section className="table-card coord-panel coord-list-panel">
      <div className="study-list-heading coord-panel-heading"><h2>Lista de candidatos e participantes</h2><div className="study-list-tools coord-table-tools"><SearchField value={search} onChange={setSearch} placeholder="Buscar por nome..." /><FilterSelect value={studyId} onChange={(id) => { setStudyId(id); setActiveCandidate(null); }} label="Filtrar por estudo" disabled={options.length === 0} describedBy={options.length === 0 ? 'candidate-list-study-help candidate-list-study-feedback' : 'candidate-list-study-help'} options={[
        { value: '', label: studyPlaceholder },
        ...options.map((study) => ({ value: study.id, label: options.some((other) => other.id !== study.id && other.title === study.title) ? `${study.title} (${study.id})` : study.title })),
      ]} /><FilterSelect value={statusFilter} onChange={setStatusFilter} label="Filtrar por status" options={['Todos os status', ...CANDIDATE_STATUSES]} />
        <button type="button" className="icon-button coord-refresh-button" aria-label="Atualizar estudos" title="Atualizar estudos" aria-busy={studiesLoading} disabled={studiesLoading} onClick={studies.reload}><RefreshCw className="coord-refresh-icon" size={16} aria-hidden="true" /></button>
      </div></div>
      <p id="candidate-list-study-help" className="coord-help-copy">A seleção exibe apenas estudos em recrutamento. A consulta dos estudos nas demais fases ainda não está disponível para o coordenador.</p>
      {studiesLoading && <p id="candidate-list-study-feedback" role="status" className="coord-help-copy">Carregando estudos…</p>}
      {studies.state.status === 'error' && <p id="candidate-list-study-feedback" role="alert" className="coord-help-copy">Não foi possível carregar os estudos. Use o ícone de atualização para tentar novamente.</p>}
      {studies.state.status === 'ready' && options.length === 0 && <p id="candidate-list-study-feedback" role="status" className="coord-help-copy">Nenhum estudo em recrutamento disponível para seleção. Não foi possível consultar candidatos.</p>}
      {tableState.status === 'ready' && Boolean(tableState.failures?.length) && <div role="alert" className="form-error">
        <p>A lista está incompleta. Não foi possível consultar os candidatos de: {tableState.failures!.map((failure) => options.find((study) => study.id === failure.studyId)?.title ?? failure.studyId).join(', ')}.</p>
        {[...new Set(tableState.failures!.map(({ message }) => message))].map((message) => <p key={message}>{message}</p>)}
        <button type="button" className="button button-outline" onClick={candidates.reload}>Tentar novamente</button>
      </div>}
      <CandidatesTable state={tableState} search={search} statusFilter={statusFilter} onOpen={setActiveCandidate} onRetry={candidates.reload} allStudies={!studyId} />
    </section>
    </div>
    {activeCandidate && <CandidateDetailsModal key={`${activeCandidate.studyId}:${activeCandidate.id}`} candidate={activeCandidate} onClose={() => setActiveCandidate(null)} onRegistered={(assessment) => {
      setActiveCandidate((current) => current?.id === assessment.candidateId && current.studyId === assessment.studyId ? { ...current, status: assessment.status } : current);
      candidates.reload();
    }} onIncluded={(inclusion) => {
      setActiveCandidate((current) => current?.id === inclusion.candidateId && current.studyId === inclusion.studyId ? { ...current, status: 'Incluído' } : current);
      candidates.reload();
    }} />}
  </div>;
}

const VISITS_STUDY_HINT = 'São exibidos os estudos em recrutamento, em execução e encerrados. Estudos encerrados ficam disponíveis apenas para consulta.';
const SCHEDULE_STUDY_HINT = 'Somente estudos em recrutamento ou em execução aceitam novos agendamentos.';

/** Estudos em que o Coordenador pode agendar: os acompanhados que ainda aceitam alterações (recrutamento e execução). */
function useSchedulableStudies(): CandidateStudiesState {
  const { state } = useFollowUpStudies();
  return useMemo(() => state.status === 'ready'
    ? { status: 'ready', options: state.options.filter((study) => isStudyWritable(study.status)).map(({ id, title }) => ({ id, title })) }
    : state, [state]);
}

function ScheduleVisitModal({ initialStudyId = '', initialParticipationId = '', onClose, onScheduled }: {
  initialStudyId?: string; initialParticipationId?: string; onClose: () => void; onScheduled: (visit: ScheduledVisit) => void;
}) {
  const studies = useSchedulableStudies();
  const { request } = useAuth();
  const busy = useRef(false);
  const close = () => { if (!busy.current) onClose(); };
  const loadParticipants = useCallback((studyId: string, signal: AbortSignal) => scheduledVisitsApi.listActiveParticipants(request, studyId, signal), [request]);
  const loadPlannedVisits = useCallback((studyId: string, signal: AbortSignal) => visitsApi.list(request, studyId, signal), [request]);

  return <Modal title="Agendar visita" description="Selecione o participante incluído, a visita prevista e a data do agendamento." onClose={close} wide>
    <ScheduleVisitForm studies={studies} studyHint={SCHEDULE_STUDY_HINT} initialStudyId={initialStudyId} initialParticipationId={initialParticipationId}
      loadParticipants={loadParticipants} loadPlannedVisits={loadPlannedVisits}
      onSchedule={(studyId, input, signal) => scheduledVisitsApi.schedule(request, studyId, input, signal)}
      onScheduled={onScheduled} onCancel={close} onBusyChange={(value) => { busy.current = value; }} />
  </Modal>;
}

function ScheduledVisitNotice({ visit, onClose }: { visit: ScheduledVisit; onClose: () => void }) {
  return <div role="status" className="notice">
    <span>Visita agendada com sucesso! {visit.participantName} · {visit.plannedVisitName} · {formatScheduledAt(visit.scheduledAt)}</span>
    <button type="button" aria-label="Fechar confirmação de agendamento" onClick={onClose}><X size={15} aria-hidden="true" /></button>
  </div>;
}

function VisitStatusModal({ visit, readOnly = false, onClose, onUpdated, onStale }: { visit: ScheduledVisit; readOnly?: boolean; onClose: () => void; onUpdated: (visit: ScheduledVisit) => void; onStale: () => void }) {
  const { request } = useAuth();
  const busy = useRef(false);
  const close = () => { if (!busy.current) onClose(); };
  const loadResults = useCallback((current: ScheduledVisit, signal: AbortSignal) => scheduledVisitsApi.getResults(request, current, signal), [request]);
  return <Modal title={visit.status === 'Agendada' && !readOnly ? 'Atualizar situação da visita' : 'Detalhes da visita'} description={`${visit.participantName} · ${visit.plannedVisitName}`} onClose={close} wide>
    {readOnly && <p role="status" className="coord-help-copy">Estudo encerrado: a situação da visita pode ser consultada, mas não alterada.</p>}
    {!readOnly && <VisitStatusForm visit={visit} renderStatus={(status) => <StatusBadge status={status} />}
      onUpdate={(current, input, signal) => scheduledVisitsApi.updateStatus(request, current, input, signal)}
      onUpdated={onUpdated} onStale={onStale} onCancel={close} onBusyChange={(value) => { busy.current = value; }} />}
    {/* O Coordenador consulta os resultados (E05); o registro (E06) é exclusivo do Pesquisador proprietário (D-04). */}
    {visit.status !== 'Agendada' && <VisitResultsPanel visit={visit} loadResults={loadResults}
      readOnlyNotice="O registro dos resultados é feito pelo Pesquisador responsável pelo estudo." />}
  </Modal>;
}

const ALL_VISIT_STATUSES = 'Todas as situações';

const followUpLabel = (study: FollowUpStudy, options: readonly FollowUpStudy[]) => {
  const title = options.some((other) => other.id !== study.id && other.title === study.title) ? `${study.title} (${study.id})` : study.title;
  return study.status === 'encerrado' ? `${title} (encerrado)` : title;
};

export function CoordinatorVisitsPage() {
  const [params, setParams] = useSearchParams();
  // Mesma lista da tela de Participantes (recrutamento, execução e encerrados): o estudo escolhido lá chega aqui pela URL.
  const followUp = useFollowUpStudies();
  const studies = followUp.state;
  const options = useMemo(() => studies.status === 'ready' ? studies.options : [], [studies]);
  const requestedStudyId = params.get('studyId') ?? '';
  const requestedParticipationId = params.get('participationId') ?? '';
  const studyId = options.some((study) => study.id === requestedStudyId) ? requestedStudyId : options[0]?.id ?? '';
  const writable = isStudyWritable(options.find((study) => study.id === studyId)?.status);
  const agenda = useScheduledVisits(studyId);
  const { request } = useAuth();
  const loadAllParticipants = useCallback((id: string, signal: AbortSignal) => scheduledVisitsApi.listParticipants(request, id, signal), [request]);
  const loadHistory = useCallback((id: string, participationId: string, signal: AbortSignal) => scheduledVisitsApi.getHistory(request, id, participationId, signal), [request]);
  const withdraw = useCallback((participant: IncludedParticipant, input: RegisterWithdrawalInput, signal: AbortSignal) =>
    scheduledVisitsApi.registerWithdrawal(request, participant, input, signal), [request]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(ALL_VISIT_STATUSES);
  // A visita aberta fica guardada à parte: recarregar a agenda não fecha o formulário nem apaga o erro exibido.
  const [active, setActive] = useState<ScheduledVisit | null>(null);
  // Vindo de "Agendar visita" na tela de Participantes, o formulário já abre com o estudo e o participante escolhidos.
  const [showNew, setShowNew] = useState(Boolean(requestedParticipationId));
  const [notice, setNotice] = useState<string | null>(null);
  const closeSchedule = useCallback(() => {
    setShowNew(false);
    // A participação na URL só serve para abrir o formulário: recarregar a página não o reabre.
    setParams((current) => {
      if (!current.has('participationId')) return current;
      const next = new URLSearchParams(current); next.delete('participationId'); return next;
    }, { replace: true });
  }, [setParams]);

  // Estudo inexistente ou fora do escopo na URL: a seleção volta para o primeiro estudo disponível, sem participação.
  useEffect(() => {
    if (studies.status === 'ready' && requestedStudyId && !options.some((study) => study.id === requestedStudyId)) {
      setShowNew(false);
      setParams((current) => { const next = new URLSearchParams(current); next.delete('studyId'); next.delete('participationId'); return next; }, { replace: true });
    }
  }, [studies.status, options, requestedStudyId, setParams]);
  // Vínculo revogado com a sessão aberta: fecha o formulário, limpa o estudo da URL e atualiza a lista de estudos.
  const reloadFollowUp = followUp.reload;
  const handleAccessDenied = useCallback(() => {
    setShowNew(false); setActive(null);
    setParams((current) => { const next = new URLSearchParams(current); next.delete('studyId'); next.delete('participationId'); return next; }, { replace: true });
    reloadFollowUp();
    setNotice(ACCESS_REVOKED_MESSAGE);
  }, [setParams, reloadFollowUp]);
  useAccessRevocation(agenda.state.status === 'error' && isAccessDenied(agenda.state.httpStatus), studyId, handleAccessDenied);
  const visits = agenda.state.status === 'ready' ? agenda.state.visits : [];
  const visible = visits.filter((visit) => visit.participantName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    && (statusFilter === ALL_VISIT_STATUSES || visit.status === statusFilter));
  const count = (status: ScheduledVisitStatus) => agenda.state.status === 'ready' ? String(visits.filter((visit) => visit.status === status).length).padStart(2, '0') : '—';

  function selectStudy(id: string) {
    setActive(null);
    setParams((current) => { const next = new URLSearchParams(current); next.set('studyId', id); next.delete('participationId'); return next; }, { replace: true });
  }

  let feedback: ReactNode;
  if (studies.status === 'loading') feedback = <span role="status">Carregando estudos…</span>;
  else if (studies.status === 'error') feedback = <span role="alert">Não foi possível carregar os estudos. Use o ícone de atualização para tentar novamente.</span>;
  else if (!studyId) feedback = <span role="status">Nenhum estudo disponível para consultar a agenda.</span>;
  else if (agenda.state.status === 'loading') feedback = <span role="status">Consultando visitas agendadas…</span>;
  else if (agenda.state.status === 'error') feedback = <div role="alert"><p>{agenda.state.message}</p><button type="button" className="button button-outline coord-secondary-button" onClick={agenda.reload}>Tentar novamente</button></div>;
  else feedback = <span role="status">{visits.length ? 'Nenhuma visita encontrada para os filtros selecionados.' : 'Nenhuma visita agendada neste estudo.'}</span>;

  return <div className="coord-page coord-visits-page">
    <PageHeader title="Visitas e avaliações" action="Agendar visita" onAction={() => { setNotice(null); setShowNew(true); }} />
    {notice && <div role="status" className="notice"><span>{notice}</span><button type="button" aria-label="Fechar notificação" onClick={() => setNotice(null)}><X size={15} aria-hidden="true" /></button></div>}
    <div className="page-content-offset">
    <StatCards items={[{ title: 'Visitas agendadas', value: count('Agendada') }, { title: 'Visitas realizadas', value: count('Realizada') }, { title: 'Ausências e cancelamentos', value: agenda.state.status === 'ready' ? String(visits.filter((visit) => visit.status === 'Ausente' || visit.status === 'Cancelada').length).padStart(2, '0') : '—' }]} />
    <section className="table-card coord-panel coord-list-panel">
      <div className="study-list-heading coord-panel-heading"><h2>Agenda de visitas</h2><div className="study-list-tools coord-table-tools">
        <SearchField value={search} onChange={setSearch} placeholder="Buscar participante..." />
        <FilterSelect value={studyId} onChange={selectStudy} label="Filtrar por estudo" disabled={options.length === 0} describedBy="visits-study-help" options={options.length
          ? options.map((study) => ({ value: study.id, label: followUpLabel(study, options) }))
          : [{ value: '', label: studies.status === 'loading' ? 'Carregando estudos…' : 'Nenhum estudo disponível' }]} />
        <FilterSelect value={statusFilter} onChange={setStatusFilter} label="Filtrar por situação" options={[ALL_VISIT_STATUSES, ...SCHEDULED_VISIT_STATUSES]} />
        <button type="button" className="icon-button coord-refresh-button" aria-label="Atualizar agenda" title="Atualizar agenda" disabled={studies.status === 'loading' || agenda.state.status === 'loading'} onClick={studies.status === 'ready' ? agenda.reload : followUp.reload}><RefreshCw className="coord-refresh-icon" size={16} aria-hidden="true" /></button>
      </div></div>
      <p id="visits-study-help" className="coord-help-copy">{VISITS_STUDY_HINT}</p>
      <div className="table-scroll coord-table-scroll"><table className="users-table coord-table coord-visits-table" aria-label="Agenda de visitas" aria-busy={agenda.state.status === 'loading'}><thead><tr><th>Participante</th><th>Visita prevista</th><th>Data / horário</th><th>Situação</th><th className="coord-th-actions">Ações</th></tr></thead><tbody>
        {visible.length ? visible.map((visit) => <tr key={visit.id}>
          <td><PersonCell name={visit.participantName} initials={initials(visit.participantName)} /></td>
          <td>{`${visit.plannedVisitOrder}. ${visit.plannedVisitName}`}</td>
          <td><time dateTime={visit.scheduledAt}>{formatScheduledAt(visit.scheduledAt)}</time></td>
          <td><StatusBadge status={visit.status} /></td>
          <td><div className="coord-row-actions"><button type="button" className="coord-text-action" onClick={() => setActive(visit)}>{visit.status === 'Agendada' && writable ? 'Atualizar situação' : 'Detalhes'}</button></div></td>
        </tr>) : <EmptyRow columns={5} message={feedback} />}
      </tbody></table></div>
    </section>
    <section className="table-card coord-panel coord-list-panel coord-history-panel" aria-labelledby="coord-history-title">
      <div className="study-list-heading coord-panel-heading"><h2 id="coord-history-title">Histórico por participante</h2></div>
      <p className="coord-help-copy">Visitas, datas, situações e resultados registrados do participante no estudo selecionado acima, em ordem cronológica. Participantes ativos podem ter a retirada registrada aqui.</p>
      <ParticipantHistoryPanel studyId={studyId} loadParticipants={loadAllParticipants} loadHistory={loadHistory} onWithdraw={writable ? withdraw : undefined} renderStatus={(status) => <StatusBadge status={status} />} />
    </section>
    </div>
    {/* Espera a lista de estudos: o estudo pré-selecionado precisa estar resolvido quando o formulário abre. */}
    {showNew && studies.status !== 'loading' && <ScheduleVisitModal initialStudyId={writable ? studyId : ''}
      initialParticipationId={requestedStudyId === studyId ? requestedParticipationId : ''} onClose={closeSchedule} onScheduled={(visit) => {
      closeSchedule();
      setNotice(`Visita agendada com sucesso! ${visit.participantName} · ${visit.plannedVisitName} · ${formatScheduledAt(visit.scheduledAt)}`);
      // Mostra o estudo do novo agendamento, já com a agenda consultada de novo na API.
      if (visit.studyId === studyId) agenda.reload(); else selectStudy(visit.studyId);
    }} />}
    {active && <VisitStatusModal key={active.id} visit={active} readOnly={!writable} onClose={() => setActive(null)} onStale={agenda.reload} onUpdated={(visit) => {
      agenda.replace(visit);
      setActive(null);
      setNotice(`Situação atualizada para “${visit.status}”: ${visit.participantName} · ${visit.plannedVisitName}.`);
    }} />}
  </div>;
}

export function CoordinatorReschedulesPage() {
  const flow = useParticipantFlow();
  const { studyId, participant, writable } = flow.context;
  const { selectStudy } = flow.selection;
  const firstStudyId = flow.options[0]?.id ?? '';
  // Sem estudo na URL, abre no primeiro estudo acompanhado.
  useEffect(() => { if (!studyId && firstStudyId) selectStudy(firstStudyId); }, [studyId, firstStudyId, selectStudy]);
  return <div className="coord-page coord-reschedules-page">
    <div className="coord-page-heading"><h1>Reagendamentos</h1></div>
    <div className="page-content-offset">
      <p className="coord-help-copy">Pedidos de reagendamento e de retirada enviados pelos participantes no aplicativo.</p>
      <ParticipantFlowSelector flow={flow} />
      {studyId
        ? <RequestsPanel key={studyId} studyId={studyId} {...(participant ? { participationId: participant.participationId } : {})} writable={writable} onAccessDenied={flow.handleAccessDenied} />
        : <p role="status">Selecione um estudo para ver os pedidos pendentes.</p>}
    </div>
  </div>;
}

export function CoordinatorReportsPage() {
  return <ReportView />;
}
