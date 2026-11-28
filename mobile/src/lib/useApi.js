import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

/** GET with loading/refreshing/error state. Re-fetches when path or query changes, or on refresh(). */
export function useApi(path, query) {
  const queryJson = JSON.stringify(query ?? {});
  const [nonce, setNonce] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: null });
  const key = `${path}?${queryJson}#${nonce}`;

  useEffect(() => {
    let active = true;
    api(path, { query: JSON.parse(queryJson) })
      .then((data) => active && setResult({ key, data, error: null }))
      .catch((error) => active && setResult((r) => ({ key, data: r.data, error })));
    return () => { active = false; };
  }, [path, queryJson, key]);

  const loading = result.key !== key;
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { data: result.data, error: loading ? null : result.error, loading, refresh };
}
