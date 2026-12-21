import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

/** Loads `path` on mount and whenever it changes. Returns { data, error, loading, reload, setData }. */
export function useApi(path, { refreshMs } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
  const ctrl = useRef(null);

  const load = useCallback(
    async (quiet = false) => {
      if (!path) return;
      if (ctrl.current) ctrl.current.abort();
      const c = new AbortController();
      ctrl.current = c;
      if (!quiet) setState((s) => ({ ...s, loading: true }));
      try {
        const data = await api(path, { signal: c.signal });
        setState({ data, error: null, loading: false });
      } catch (err) {
        if (err.name === 'AbortError') return;
        setState((s) => ({ ...s, error: err, loading: false }));
      }
    },
    [path]
  );

  useEffect(() => {
    load();
    return () => ctrl.current && ctrl.current.abort();
  }, [load]);

  useEffect(() => {
    if (!refreshMs) return undefined;
    const id = setInterval(() => load(true), refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);

  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload: load, setData };
}
