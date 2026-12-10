import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { formatDateTime } from '../participants/apiErrors';
import { formatRate, NO_INCLUDED_LABEL } from './format';
import { monitoringApi, type StudyReport } from './monitoringApi';
import { resolveStudyId, StudyPicker } from './StudyPicker';
import { ACCESS_REVOKED_MESSAGE, isAccessDenied, useAccessRevocation } from './useAccessRevocation';
import { useMonitoringStudies } from './useMonitoringStudies';
import { useStudyResource } from './useStudyResource';

export function reportTitle(report: Pick<StudyReport, 'studyTitle'>) { return `Relatório do estudo — ${report.studyTitle}`; }

function GroupTable({ label, rows }: { label: string; rows: { status: string; count: number }[] }) {
  return <table className="users-table coord-table report-table" aria-label={label}>
    <thead><tr><th scope="col">Situação</th><th scope="col">Quantidade</th></tr></thead>
    <tbody>{rows.length ? rows.map((row) => <tr key={row.status}><td>{row.status}</td><td>{row.count}</td></tr>) : <tr><td colSpan={2}>Nenhum registro neste estudo.</td></tr>}</tbody>
  </table>;
}

function ReportDocument({ report }: { report: StudyReport }) {
  const { summary } = report;
  const totals: [string, string][] = [
    ['Candidatos cadastrados', String(summary.candidates)], ['Participantes já incluídos', String(summary.included)], ['Vagas disponíveis', String(summary.vacancies)],
    ['Visitas realizadas', String(summary.visitsRealized)], ['Visitas pendentes de registro', String(summary.visitsPending)],
    ['Taxa de retirada', summary.dropoutRate === null ? NO_INCLUDED_LABEL : formatRate(summary.dropoutRate)],
  ];
  return <article className="report-document" aria-labelledby="report-title">
    <header className="report-header">
      <h2 id="report-title">{reportTitle(report)}</h2>
      <p>Emitido em {formatDateTime(report.generatedAt)}</p>
    </header>
    <section aria-labelledby="report-summary-title" className="report-section">
      <h3 id="report-summary-title">Resumo do estudo</h3>
      <table className="users-table coord-table report-table" aria-label="Resumo do estudo"><tbody>
        {totals.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}
      </tbody></table>
    </section>
    <section aria-labelledby="report-recruitment-title" className="report-section">
      <h3 id="report-recruitment-title">Recrutamento por situação</h3>
      <GroupTable label="Recrutamento por situação" rows={report.recruitment} />
    </section>
    <section aria-labelledby="report-visits-title" className="report-section">
      <h3 id="report-visits-title">Visitas por situação</h3>
      <GroupTable label="Visitas por situação" rows={report.visits} />
    </section>
  </article>;
}

/** Relatório por estudo (RF22) para Coordenador e Pesquisador, com impressão do navegador (Salvar como PDF). */
export function ReportView() {
  const [params, setParams] = useSearchParams();
  const [refreshStudiesAfterClear, setRefreshStudiesAfterClear] = useState(false);
  const studies = useMonitoringStudies();
  const studyId = resolveStudyId(studies.state, params.get('studyId'));
  const { state, reload } = useStudyResource(monitoringApi.getReport, studyId || null);
  // Vínculo revogado com a sessão aberta: descarta o relatório anterior, limpa o estudo da URL e atualiza a lista.
  const handleAccessDenied = useCallback(() => {
    setParams((current) => { const next = new URLSearchParams(current); next.delete('studyId'); return next; }, { replace: true });
    setRefreshStudiesAfterClear(true);
  }, [setParams]);
  useEffect(() => {
    if (!refreshStudiesAfterClear || params.has('studyId')) return;
    setRefreshStudiesAfterClear(false);
    studies.reload();
  }, [refreshStudiesAfterClear, params, studies.reload]);
  useAccessRevocation(state.status === 'error' && isAccessDenied(state.httpStatus), studyId, handleAccessDenied);
  const select = (id: string) => setParams((current) => { const next = new URLSearchParams(current); next.set('studyId', id); return next; }, { replace: true });

  return <div className="coord-page coord-reports-page">
    <div className="coord-page-heading no-print">
      <h1>Relatórios</h1>
      <button type="button" className="button button-primary coord-primary-button" disabled={state.status !== 'ready'} onClick={() => window.print()}><Printer size={13} /> Imprimir / salvar como PDF</button>
    </div>
    <div className="page-content-offset">
      <StudyPicker studies={studies.state} value={studyId} onChange={select} onRetry={studies.reload} />
      {state.status === 'error' && isAccessDenied(state.httpStatus) && <p role="status" className="coord-help-copy">{ACCESS_REVOKED_MESSAGE}</p>}
      {state.status === 'loading' && <p role="status">Consultando relatório…</p>}
      {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
      {state.status === 'ready' && <ReportDocument report={state.data} />}
    </div>
  </div>;
}
