import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * The search params after setting `key` to `value`: the key is dropped when
 * the value is the default (or empty), and every other param is kept.
 */
export function withParam(params: URLSearchParams, key: string, value: string, def = ''): URLSearchParams {
  const next = new URLSearchParams(params);
  if (value === def || value === '') next.delete(key);
  else next.set(key, value);
  return next;
}

/**
 * A list filter kept in the address (Dec 10 UI review): Back, a refresh or a
 * shared link opens the list exactly as it was. Same shape as useState for a
 * string. Writes replace the history entry, so typing in a search box does not
 * fill Back with one entry per letter.
 */
export function useUrlState(key: string, def = '', opts?: { local?: boolean }): [string, (v: string) => void] {
  const [params, setParams] = useSearchParams();
  // Embedded copies (a list inside a project page) keep their filter to themselves.
  const [own, setOwn] = useState(def);
  const value = opts?.local ? own : (params.get(key) ?? def);
  const set = useCallback((v: string) => {
    if (opts?.local) { setOwn(v); return; }
    setParams((cur) => withParam(cur, key, v, def), { replace: true });
  }, [key, def, setParams, opts?.local]);
  return [value, set];
}
