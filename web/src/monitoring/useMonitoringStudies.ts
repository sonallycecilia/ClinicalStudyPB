import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { listFollowUpStudies, type FollowUpStudy } from '../participants/followUpStudies';
import { studiesApi } from '../studies/studiesApi';
import { monitoringMock } from './monitoringMock';

export type MonitoringStudiesState =
  | { status: 'loading' }
  | { status: 'ready'; options: readonly FollowUpStudy[] }
  | { status: 'error' };

const KNOWN = ['recrutamento', 'execução', 'encerrado'];

/** Coordenador: /studies/acompanhamento. Pesquisador: seus estudos (/studies). Planejamento não tem dados a acompanhar. */
export function useMonitoringStudies(): { state: MonitoringStudiesState; reload: () => void } {
  const { request, user } = useAuth();
  const role = user?.role;
  const [state, setState] = useState<MonitoringStudiesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    const load = monitoringMock.enabled
      ? Promise.resolve<readonly FollowUpStudy[]>(monitoringMock.studies)
      : role === 'Pesquisador'
        ? studiesApi.list(request, controller.signal).then((studies) => studies
          .filter((study) => KNOWN.includes(study.status))
          .map((study) => ({ id: study.id, title: study.title, status: study.status as FollowUpStudy['status'] })))
        : listFollowUpStudies(request, controller.signal);
    load
      .then((options) => { if (!controller.signal.aborted) setState({ status: 'ready', options }); })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'error' }); });
    return () => controller.abort();
  }, [request, role, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
}
