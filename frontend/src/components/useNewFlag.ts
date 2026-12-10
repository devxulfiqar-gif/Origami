import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * `?new=1` on a list page opens its own "new" form (from "+ New" in the top
 * bar). Returns whether it is set and a function that clears it, so Back or
 * a refresh doesn't open the form again.
 */
export function useNewFlag(enabled = true): [boolean, () => void] {
  const [params, setParams] = useSearchParams();
  const on = enabled && params.get('new') === '1';
  const clear = useCallback(() => {
    setParams((cur) => { const n = new URLSearchParams(cur); n.delete('new'); return n; }, { replace: true });
  }, [setParams]);
  return [on, clear];
}
