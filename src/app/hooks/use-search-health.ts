import { useCallback, useEffect, useState } from 'react';

import environment from '../environment';

type SearchHealth =
  'initial' | 'checking' | 'ready' | 'rechecking' | 'unavailable';

async function isHealthy(signal: AbortSignal) {
  try {
    const host = environment.NEXT_PUBLIC_TYPESENSE_HOST.replace(/\/$/, '');
    const response = await fetch(`${host}/health`, {
      cache: 'no-store',
      signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]),
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return (
      typeof body === 'object' &&
      body !== null &&
      'ok' in body &&
      body.ok === true
    );
  } catch {
    return false;
  }
}

export default function useSearchHealth() {
  const [status, setStatus] = useState<SearchHealth>('initial');
  const reportFailure = useCallback(() => {
    setStatus('rechecking');
  }, []);

  useEffect(() => {
    if (status === 'ready') return;
    if (status === 'initial') {
      setStatus('checking');
      return;
    }

    const controller = new AbortController();
    let isPending = false;
    async function check() {
      if (isPending) return;
      isPending = true;
      const isAvailable = await isHealthy(controller.signal);
      isPending = false;
      if (!controller.signal.aborted) {
        setStatus(isAvailable ? 'ready' : 'unavailable');
      }
    }

    function checkIfVisible() {
      if (!document.hidden) void check();
    }

    if (status !== 'unavailable') {
      void check();
      return () => {
        controller.abort();
      };
    }

    const timer = setInterval(checkIfVisible, 30_000);
    document.addEventListener('visibilitychange', checkIfVisible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkIfVisible);
    };
  }, [status]);

  return { status, reportFailure };
}
