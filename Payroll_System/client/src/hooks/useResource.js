import { useCallback, useEffect, useRef, useState } from 'react';

export function useResource(loader, deps = []) {
  const [state, setState] = useState({
    data: null,
    meta: null,
    loading: true,
    error: null,
  });
  const mounted = useRef(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: null }));
    try {
      const result = await loaderRef.current();
      if (!mounted.current) return result;
      setState({
        data: result?.items ?? result?.data ?? result,
        meta: result?.meta ?? null,
        loading: false,
        error: null,
      });
      return result;
    } catch (error) {
      if (mounted.current) {
        setState({ data: null, meta: null, loading: false, error });
      }
      return null;
    }
  }, []);

  useEffect(() => {
    load();
    // The caller controls reloads through the deps array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ...state, reload: load };
}
