import { useEffect, useRef } from 'react';

/** 403/404 ao consultar o estudo selecionado: o vínculo foi revogado (ou o estudo saiu do escopo) durante a sessão. */
export const isAccessDenied = (httpStatus: number | undefined) => httpStatus === 403 || httpStatus === 404;

export const ACCESS_REVOKED_MESSAGE = 'Seu acesso a este estudo foi alterado. A seleção foi limpa e a lista de estudos foi atualizada.';

/**
 * Dispara `onRevoked` uma vez por estudo quando a API nega o acesso ao estudo selecionado.
 * A guarda por estudo evita laço de recarga caso o estudo continue na lista e continue negado.
 */
export function useAccessRevocation(denied: boolean, studyId: string, onRevoked: (studyId: string) => void) {
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (!denied || !studyId || handled.current.has(studyId)) return;
    handled.current.add(studyId);
    onRevoked(studyId);
  }, [denied, studyId, onRevoked]);
}
