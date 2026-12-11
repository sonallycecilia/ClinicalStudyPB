import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime } from '../participants/apiErrors';
import { formatDay } from './format';
import { CLOSED_BY_DIRECT_WITHDRAWAL, monitoringApi, MonitoringApiError, type PendingRequest, type RequestAction } from './monitoringApi';
import { isAccessDenied, useAccessRevocation } from './useAccessRevocation';
import { useStudyResource } from './useStudyResource';

interface RequestsPanelProps {
  studyId: string;
  /** Quando informado, lista somente os pedidos deste participante. */
  participationId?: string;
  /** Estudos encerrados são somente leitura. */
  writable: boolean;
  /** O estudo passou a negar acesso (vínculo revogado): quem hospeda o painel limpa a seleção e recarrega os estudos. */
  onAccessDenied?: (studyId: string) => void;
}

/** Nome do participante; sem ele na resposta, identifica o pedido pela participação ou pela visita. */
export const requestLabel = (item: PendingRequest) => item.participantName
  ?? (item.kind === 'Retirada' ? `Participação ${item.participationId}` : `Visita ${item.scheduledVisitId}`);

const DONE: Record<RequestAction, (kind: PendingRequest['kind']) => string> = {
  Aceitar: () => 'aceito', Recusar: () => 'recusado', Efetivar: () => 'efetivada',
};

/** Pedidos pendentes de reagendamento (aceitar/recusar) e de retirada (efetivar) do estudo (RF19/RF20). */
export function RequestsPanel({ studyId, participationId, writable, onAccessDenied }: RequestsPanelProps) {
  const { request } = useAuth();
  const { state, reload } = useStudyResource(monitoringApi.listPendingRequests, studyId || null);
  useAccessRevocation(state.status === 'error' && isAccessDenied(state.httpStatus), studyId, (id) => onAccessDenied?.(id));
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);

  // A linha decidida some da lista; levar o foco ao resultado evita perder a posição de quem usa teclado/leitor de tela.
  useEffect(() => { if (notice) noticeRef.current?.focus(); }, [notice]);
  useEffect(() => { if (failure) failureRef.current?.focus(); }, [failure]);

  const decide = useCallback(async (item: PendingRequest, action: RequestAction) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(item.key); setFailure(null); setNotice('');
    try {
      const result = await monitoringApi.decideRequest(request, item, action);
      setNotice(result.status === CLOSED_BY_DIRECT_WITHDRAWAL
        ? `A retirada de ${requestLabel(item)} já havia sido registrada diretamente pela equipe (RF16). Pedido no estado “${CLOSED_BY_DIRECT_WITHDRAWAL}”.`
        : `${item.kind} de ${requestLabel(item)} ${DONE[action](item.kind)}.`);
      reload();
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Não foi possível registrar a decisão. Tente novamente.';
      setFailure({ id: item.key, message });
      // 409: já processado (por outra pessoa ou reenvio) ou estado incompatível; a lista é atualizada.
      if (error instanceof MonitoringApiError && error.status === 409) reload();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }, [request, reload]);

  // Reagendamentos podem não informar a participação; sem ela não há como filtrar, então permanecem visíveis.
  const items = state.status === 'ready' ? state.data.filter((item) => !participationId || !item.participationId || item.participationId === participationId) : [];

  return <section className="table-card coord-panel coord-list-panel" aria-label="Pedidos pendentes" aria-busy={state.status === 'loading'}>
    <div className="study-list-heading coord-panel-heading"><h2>Pedidos pendentes</h2></div>
    {notice && <p ref={noticeRef} tabIndex={-1} role="status" className="notice"><span>{notice}</span></p>}
    {!writable && <p role="status" className="coord-help-copy">Estudo encerrado: pedidos não podem ser decididos.</p>}
    {failure && <p ref={failureRef} tabIndex={-1} role="alert" className="form-error">{failure.message}</p>}
    {state.status === 'loading' && <p role="status">Consultando pedidos…</p>}
    {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
    {state.status === 'ready' && <div className="table-scroll coord-table-scroll"><table className="users-table coord-table" aria-label="Pedidos pendentes do estudo">
      <thead><tr><th scope="col">Participante</th><th scope="col">Tipo</th><th scope="col">Visita</th><th scope="col">Data vigente</th><th scope="col">Data sugerida</th><th scope="col">Motivo</th><th scope="col" className="coord-th-actions">Decisão</th></tr></thead>
      <tbody>
        {items.length ? items.map((item) => {
          const label = requestLabel(item);
          const disabled = !writable || busy !== null;
          return <tr key={item.key}>
            <td>{label}</td>
            <td>{item.kind}{item.requestedAt && <small className="coord-cell-note">Solicitada em {formatDateTime(item.requestedAt)}</small>}</td>
            <td>{item.visitName ?? '—'}</td>
            <td>{item.currentDate ? formatDay(item.currentDate) : '—'}</td>
            <td>{item.suggestedDate ? formatDay(item.suggestedDate) : '—'}</td>
            <td>{item.reason ?? '—'}</td>
            <td><div className="coord-row-actions">
              {item.kind === 'Reagendamento' ? <>
                <button type="button" className="button coord-danger-button" disabled={disabled} aria-label={`Recusar reagendamento de ${label}`} onClick={() => void decide(item, 'Recusar')}><X size={13} /> Recusar</button>
                <button type="button" className="button button-primary coord-primary-button" disabled={disabled} aria-label={`Aceitar reagendamento de ${label}`} onClick={() => void decide(item, 'Aceitar')}><Check size={13} /> {busy === item.key ? 'Enviando…' : 'Aceitar'}</button>
              </> : <button type="button" className="button button-primary coord-primary-button" disabled={disabled} aria-label={`Efetivar retirada de ${label}`} onClick={() => void decide(item, 'Efetivar')}><Check size={13} /> {busy === item.key ? 'Enviando…' : 'Efetivar retirada'}</button>}
            </div></td>
          </tr>;
        }) : <tr><td colSpan={7}>Nenhum pedido pendente{participationId ? ' para este participante' : ' neste estudo'}.</td></tr>}
      </tbody>
    </table></div>}
  </section>;
}

/** Resumo dos pedidos pendentes no painel: contagem e os três mais antigos, com acesso à tela de decisão. */
export function PendingRequestsPreview({ studyId }: { studyId: string }) {
  const navigate = useNavigate();
  const { state, reload } = useStudyResource(monitoringApi.listPendingRequests, studyId);
  return <section className="table-card coord-panel coord-requests-preview" aria-label="Resumo de pedidos pendentes" aria-busy={state.status === 'loading'}>
    <h2>Pedidos pendentes</h2>
    {state.status === 'loading' && <p role="status">Consultando pedidos…</p>}
    {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
    {state.status === 'ready' && <>
      <p role="status"><strong>{String(state.data.length).padStart(2, '0')}</strong> {state.data.length === 1 ? 'pedido aguardando decisão' : 'pedidos aguardando decisão'}</p>
      <ul className="monitoring-preview-list">{state.data.slice(0, 3).map((item) => <li key={item.key}>{requestLabel(item)} · {item.kind}</li>)}</ul>
      <button type="button" className="coord-text-action" onClick={() => navigate(`/coordenador/reagendamentos?${new URLSearchParams({ studyId })}`)}>Analisar pedidos</button>
    </>}
  </section>;
}
