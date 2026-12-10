import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import type { AuthenticatedRequest } from '../studies/studiesApi';

export type ResourceState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; httpStatus?: number | undefined };

/** Consulta um recurso de um estudo; cancela ao trocar de estudo e permite tentar novamente. */
export function useStudyResource<T>(load: (request: AuthenticatedRequest, studyId: string, signal: AbortSignal) => Promise<T>, studyId: string | null) {
  const { request } = useAuth();
  const [state, setState] = useState<ResourceState<T>>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!studyId) { setState({ status: 'idle' }); return undefined; }
    const controller = new AbortController();
    setState({ status: 'loading' });
    load(request, studyId, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setState({ status: 'ready', data }); })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const httpStatus = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;
        setState({ status: 'error', message: error instanceof Error && error.message ? error.message : 'Não foi possível concluir a consulta. Tente novamente.', httpStatus });
      });
    return () => controller.abort();
  }, [request, load, studyId, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { state, reload };
}
