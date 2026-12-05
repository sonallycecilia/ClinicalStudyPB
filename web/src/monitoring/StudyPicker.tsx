import { useId } from 'react';
import type { MonitoringStudiesState } from './useMonitoringStudies';

interface StudyPickerProps {
  studies: MonitoringStudiesState;
  value: string;
  onChange: (studyId: string) => void;
  onRetry: () => void;
  label?: string;
}

/** Seletor de estudo compartilhado por painel, relatório e pedidos, com estados de carga, falha e lista vazia. */
export function StudyPicker({ studies, value, onChange, onRetry, label = 'Estudo' }: StudyPickerProps) {
  const id = useId();
  const options = studies.status === 'ready' ? studies.options : [];
  return <div className="monitoring-picker no-print">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} disabled={options.length === 0} onChange={(event) => onChange(event.target.value)}>
      {options.length === 0 && <option value="">{studies.status === 'loading' ? 'Carregando estudos…' : 'Nenhum estudo disponível'}</option>}
      {options.map((study) => <option key={study.id} value={study.id}>{study.status === 'encerrado' ? `${study.title} (encerrado)` : study.title}</option>)}
    </select>
    {studies.status === 'loading' && <span role="status">Carregando estudos…</span>}
    {studies.status === 'error' && <div role="alert" className="monitoring-error"><span>Não foi possível carregar os estudos.</span><button type="button" className="button button-outline" onClick={onRetry}>Tentar novamente</button></div>}
    {studies.status === 'ready' && options.length === 0 && <span role="status">Nenhum estudo em andamento para consultar.</span>}
  </div>;
}

/** Estudo escolhido na URL (?studyId=) quando válido; senão o primeiro da lista. */
export function resolveStudyId(studies: MonitoringStudiesState, requested: string | null): string {
  if (studies.status !== 'ready' || studies.options.length === 0) return '';
  return studies.options.some((study) => study.id === requested) ? requested! : studies.options[0].id;
}
