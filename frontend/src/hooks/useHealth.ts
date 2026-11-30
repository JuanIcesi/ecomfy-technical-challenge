import { useCallback, useEffect, useState } from 'react';
import { getHealth } from '../services/api';
import type { SystemStatus } from '../types/api';

interface UseHealthResult {
  status: SystemStatus;
  lastCheckedAt: Date | null;
  refresh: () => void;
}

export function useHealth(): UseHealthResult {
  const [status, setStatus] = useState<SystemStatus>('checking');
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setStatus('checking');
    setRefreshKey((current) => current + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth(): Promise<void> {
      try {
        const health = await getHealth(controller.signal);
        setStatus(
          health.status === 'ok' && health.database === 'connected'
            ? 'operational'
            : 'database-unavailable',
        );
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setStatus('backend-unavailable');
      } finally {
        if (!controller.signal.aborted) setLastCheckedAt(new Date());
      }
    }

    void checkHealth();
    return () => controller.abort();
  }, [refreshKey]);

  return { status, lastCheckedAt, refresh };
}
