import { useCallback, useEffect, useState } from 'react';

interface AsyncState<T> {
  data?: T;
  loading: boolean;
  error?: string;
  reload(): void;
}

/**
 * 비동기 조회 결과를 화면에서 쓰기 쉽게 감싼다.
 * load가 undefined면(아직 조건이 안 갖춰짐) 아무것도 하지 않는다.
 */
export function useAsync<T>(load: (() => Promise<T>) | undefined, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(Boolean(load));
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!load) return;
    let cancelled = false;
    setLoading(true);
    setError(undefined);
    load()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '알 수 없는 오류가 발생했습니다.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // load는 매 렌더마다 새로 만들어지므로 deps로만 다시 불러올 시점을 정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, loading, error, reload };
}
