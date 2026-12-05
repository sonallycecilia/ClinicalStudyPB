import { useCallback, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime } from '../participants/apiErrors';
import { monitoringApi, MonitoringApiError, type PendingRequest, type RequestDecision } from './monitoringApi';
import { useStudyResource } from './useStudyResource';

interface RequestsPanelProps {
  studyId: string;
  /** Quando informado, lista somente os pedidos deste participante. */
  participationId?: string;
  /** Estudos encerrados são somente leitura. */
  writable: boolean;
}

/** Pedidos pendentes de reagendamento e retirada (RF19/RF20) e decisão do coordenador. */
export function RequestsPanel({ studyId, participationId, writable }: RequestsPanelProps) {
  const { request } = useAuth();
  const { state, reload } = useStudyResource(monitoringApi.listPendingRequests, studyId || null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);

  const decide = useCallback(async (item: PendingRequest, decision: RequestDecision) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(item.id); setFailure(null); setNotice('');
    try {
      const result = await monitoringApi.decideRequest(request, item.studyId, item.id, decision);
      setNotice(`Pedido de ${item.type === 'Retirada' ? 'retirada' : 'reagendamento'} de ${item.participantName} ${result.status === 'Aprovada' ? 'aprovado' : 'recusado'}.`);
      reload();
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Não foi possível registrar a decisão. Tente novamente.';
      setFailure({ id: item.id, message });
      // 409: já processado (por outra pessoa ou reenvio); a lista é atualizada e o pedido some.
      if (error instanceof MonitoringApiError && error.status === 409) reload();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }, [request, reload]);

  const items = state.status === 'ready' ? state.data.filter((item) => !participationId || item.participationId === participationId) : [];

  return <section className="table-card coord-panel coord-list-panel" aria-label="Pedidos pendentes" aria-busy={state.status === 'loading'}>
    <div className="study-list-heading coord-panel-heading"><h2>Pedidos pendentes</h2></div>
    {notice && <p role="status" className="notice"><span>{notice}</span></p>}
    {!writable && <p role="status" className="coord-help-copy">Estudo encerrado: pedidos não podem ser decididos.</p>}
    {failure && <p role="alert" className="form-error">{failure.message}</p>}
    {state.status === 'loading' && <p role="status">Consultando pedidos…</p>}
    {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
    {state.status === 'ready' && <div className="table-scroll coord-table-scroll"><table className="users-table coord-table" aria-label="Pedidos pendentes do estudo">
      <thead><tr><th scope="col">Participante</th><th scope="col">Tipo</th><th scope="col">Visita</th><th scope="col">Data sugerida</th><th scope="col">Motivo</th><th scope="col" className="coord-th-actions">Decisão</th></tr></thead>
      <tbody>
        {items.length ? items.map((item) => <tr key={item.id}>
          <td>{item.participantName}</td><td>{item.type}</td><td>{item.visitName ?? '—'}</td>
          <td>{item.requestedDate ? formatDateTime(item.requestedDate) : '—'}</td><td>{item.reason || '—'}</td>
          <td><div className="coord-row-actions">
            <button type="button" className="button coord-danger-button" disabled={!writable || busy !== null} aria-label={`Recusar pedido de ${item.participantName}`} onClick={() => void decide(item, 'Recusada')}><X size={13} /> Recusar</button>
            <button type="button" className="button button-primary coord-primary-button" disabled={!writable || busy !== null} aria-label={`Aprovar pedido de ${item.participantName}`} onClick={() => void decide(item, 'Aprovada')}><Check size={13} /> {busy === item.id ? 'Enviando…' : 'Aprovar'}</button>
          </div></td>
        </tr>) : <tr><td colSpan={6}>Nenhum pedido pendente{participationId ? ' para este participante' : ' neste estudo'}.</td></tr>}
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
      <ul className="monitoring-preview-list">{state.data.slice(0, 3).map((item) => <li key={item.id}>{item.participantName} · {item.type}</li>)}</ul>
      <button type="button" className="coord-text-action" onClick={() => navigate(`/coordenador/reagendamentos?${new URLSearchParams({ studyId })}`)}>Analisar pedidos</button>
    </>}
  </section>;
}
