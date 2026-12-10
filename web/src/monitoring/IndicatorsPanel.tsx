import { formatRate, NO_INCLUDED_LABEL } from './format';
import { monitoringApi, type StudyIndicators } from './monitoringApi';
import { isAccessDenied, useAccessRevocation } from './useAccessRevocation';
import { useStudyResource } from './useStudyResource';

const pad = (value: number) => String(value).padStart(2, '0');

export function indicatorItems(data: StudyIndicators) {
  return [
    { title: 'Candidatos cadastrados', value: pad(data.candidates) },
    { title: 'Participantes já incluídos', value: pad(data.included) },
    { title: 'Vagas disponíveis', value: pad(data.vacancies) },
    { title: 'Visitas realizadas', value: pad(data.visitsRealized) },
    { title: 'Visitas pendentes de registro', value: pad(data.visitsPending) },
    { title: 'Taxa de retirada', value: data.dropoutRate === null ? NO_INCLUDED_LABEL : formatRate(data.dropoutRate) },
  ];
}

/** Seis indicadores do estudo selecionado (RF21). Troca de estudo cancela a consulta anterior. */
export function IndicatorsPanel({ studyId, onAccessDenied }: { studyId: string; onAccessDenied?: (studyId: string) => void }) {
  const { state, reload } = useStudyResource(monitoringApi.getIndicators, studyId || null);
  useAccessRevocation(state.status === 'error' && isAccessDenied(state.httpStatus), studyId, (id) => onAccessDenied?.(id));
  const empty = state.status === 'ready' && state.data.candidates === 0 && state.data.included === 0 && state.data.visitsRealized === 0 && state.data.visitsPending === 0;

  return <section className="monitoring-indicators" aria-label="Indicadores do estudo" aria-busy={state.status === 'loading'}>
    {state.status === 'loading' && <p role="status">Consultando indicadores…</p>}
    {state.status === 'error' && <div role="alert" className="monitoring-error"><span>{state.message}</span><button type="button" className="button button-outline" onClick={reload}>Tentar novamente</button></div>}
    {state.status === 'idle' && <p role="status">Selecione um estudo para ver os indicadores.</p>}
    {state.status === 'ready' && <>
      <div className="coord-stat-grid coord-stat-grid-6">{indicatorItems(state.data).map((item) => (
        <article className="study-stat-card coord-stat-card" key={item.title}><span>{item.title}</span><div><strong>{item.value}</strong></div></article>
      ))}</div>
      {empty && <p role="status" className="coord-help-copy">Este estudo ainda não possui registros de candidatos, inclusões ou visitas.</p>}
    </>}
  </section>;
}
