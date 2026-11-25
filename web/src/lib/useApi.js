import { useEffect, useState } from 'react';
import { api } from '../api/client';

/**
 * GET with loading/error state. Re-fetches when path or query changes, or when reload() is called.
 * Loading is derived (result key differs from the current request key), so no setState runs synchronously in the effect.
 */
export function useApi(path, query) {
  const queryJson = JSON.stringify(query ?? {});
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: null });
  const key = `${path}?${queryJson}#${nonce}`;

  useEffect(() => {
    const ctrl = new AbortController();
    api(path, { query: JSON.parse(queryJson), signal: ctrl.signal })
      .then((data) => setResult({ key, data, error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setResult({ key, data: null, error });
      });
    return () => ctrl.abort();
  }, [path, queryJson, key]);

  const loading = result.key !== key;
  return { data: result.data, error: loading ? null : result.error, loading, reload: () => setNonce((n) => n + 1) };
}
