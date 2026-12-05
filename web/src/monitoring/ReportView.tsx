import { useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { formatDateTime } from '../participants/apiErrors';
import { formatRate } from './IndicatorsPanel';
import { monitoringApi, type StudyReport } from './monitoringApi';
import { resolveStudyId, StudyPicker } from './StudyPicker';
import { useMonitoringStudies } from './useMonitoringStudies';
import { useStudyResource } from './useStudyResource';

const formatDate = (iso: string) => /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : iso;

export function reportTitle(report: Pick<StudyReport, 'studyTitle'>) { return `Relatório do estudo — ${report.studyTitle}`; }

function ReportDocument({ report }: { report: StudyReport }) {
  const { summary } = report;
  const totals: [string, string][] = [
    ['Candidatos', String(summary.candidates)], ['Incluídos', String(summary.included)], ['Vagas disponíveis', String(summary.vacancies)],
    ['Retirados', String(summary.withdrawn)], ['Taxa de desistência', formatRate(summary.dropoutRate)],
    ['Visitas agendadas', String(summary.visitsScheduled)], ['Visitas realizadas', String(summary.visitsRealized)],
    ['Visitas pendentes', String(summary.visitsPending)], ['Ausências', String(summary.visitsAbsent)],
  ];
  return <article className="report-document" aria-labelledby="report-title">
    <header className="report-header">
      <h2 id="report-title">{reportTitle(report)}</h2>
      <p>Situação do estudo: <strong>{report.status}</strong> · Emitido em {formatDateTime(report.generatedAt)}</p>
    </header>
    <section aria-labelledby="report-summary-title" className="report-section">
      <h3 id="report-summary-title">Resumo de recrutamento e visitas</h3>
      <table className="users-table coord-table report-table" aria-label="Resumo do estudo"><tbody>
        {totals.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}
      </tbody></table>
    </section>
    <section aria-labelledby="report-detail-title" className="report-section">
      <h3 id="report-detail-title">Detalhe por participante</h3>
      <table className="users-table coord-table report-table" aria-label="Detalhe dos participantes">
        <thead><tr><th scope="col">Participante</th><th scope="col">Situação</th><th scope="col">Inclusão</th><th scope="col">Visitas realizadas</th><th scope="col">Visitas pendentes</th></tr></thead>
        <tbody>
          {report.participants.length ? report.participants.map((row) => <tr key={row.participationId}>
            <td>{row.name}</td><td>{row.status}</td><td>{formatDate(row.includedAt)}</td><td>{row.visitsRealized}</td><td>{row.visitsPending}</td>
          </tr>) : <tr><td colSpan={5}>Nenhum participante incluído neste estudo.</td></tr>}
        </tbody>
      </table>
    </section>
  </article>;
}

/** Relatório por estudo (RF22) para Coordenador e Pesquisador, com impressão do navegador (Salvar como PDF). */
export function ReportView() {
  const [params, setParams] = useSearchParams();
  const studies = useMonitoringStudies();
  const studyId = resolveStudyId(studies.state, params.get('studyId'));
  const { state, reload } = useStudyResource(monitoringApi.getReport, studyId || null);
  const select = (id: string) => setParams((current) => { const next = new URLSearchParams(current); next.set('studyId', id); return next; }, { replace: true });

  return <div className="coord-page coord-reports-page">
    <div className="coord-page-heading no-print">
      <h1>Relatórios</h1>
      <button type="button" className="button button-primary coord-primary-button" disabled={state.status !== 'ready'} onClick={() => window.print()}><Printer size={13} /> Imprimir relatório</button>
    </div>
    <div className="page-content-offset">
      <StudyPicker studies={studies.state} value={studyId} onChange={select} onRetry={studies.reload} />
      {state.status === 'loading' && <p role="status">Consultando relatório…</p>}
      {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
      {state.status === 'ready' && <ReportDocument report={state.data} />}
    </div>
  </div>;
}
