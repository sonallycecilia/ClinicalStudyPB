import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { CandidateAccountsApiError, candidateAccountsApi } from './candidateAccountsApi';
import type { CandidateAccountsState } from './CandidateForm';

export function useCandidateAccounts(): CandidateAccountsState {
  const { request } = useAuth();
  const [accounts, setAccounts] = useState<CandidateAccountsState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setAccounts({ status: 'loading' });
    void candidateAccountsApi.listEligibleParticipants(request, controller.signal)
      .then((selection) => { if (!controller.signal.aborted) setAccounts({ status: 'ready', selection }); })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof CandidateAccountsApiError
          ? error.message
          : 'Não foi possível carregar as contas de participantes. Tente novamente.';
        setAccounts({ status: 'error', message });
      });
    return () => controller.abort();
  }, [request]);

  return accounts;
}
