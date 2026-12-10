import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { isAccessDenied, useAccessRevocation } from './useAccessRevocation';

afterEach(cleanup);

describe('useAccessRevocation (S4-CONT-WEB2-01)', () => {
  it.each([[403, true], [404, true], [401, false], [409, false], [500, false], [undefined, false]])('status %s → acesso negado: %s', (status, expected) => {
    expect(isAccessDenied(status)).toBe(expected);
  });

  it('não dispara sem negativa nem sem estudo selecionado', () => {
    const onRevoked = vi.fn();
    renderHook(() => useAccessRevocation(false, 's1', onRevoked));
    renderHook(() => useAccessRevocation(true, '', onRevoked));
    expect(onRevoked).not.toHaveBeenCalled();
  });

  it('dispara uma vez por estudo, mesmo se a negativa se repetir, e de novo para outro estudo', () => {
    const onRevoked = vi.fn();
    const { rerender } = renderHook(({ denied, id }) => useAccessRevocation(denied, id, onRevoked), { initialProps: { denied: true, id: 's1' } });
    expect(onRevoked).toHaveBeenCalledTimes(1);
    rerender({ denied: false, id: 's1' });
    rerender({ denied: true, id: 's1' });
    expect(onRevoked).toHaveBeenCalledTimes(1);
    rerender({ denied: true, id: 's2' });
    expect(onRevoked).toHaveBeenCalledTimes(2);
    expect(onRevoked).toHaveBeenLastCalledWith('s2');
  });
});
