import { useEffect, useState } from 'react';

type ConnectionState = 'checking' | 'connected' | 'disconnected';

interface HealthResponse {
  status: 'ok';
  database: 'connected';
  timestamp: string;
}

const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

function App() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>('checking');
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth(): Promise<void> {
      try {
        const response = await fetch(`${apiUrl}/health`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Health check failed with status ${response.status}`);
        }

        const data = (await response.json()) as HealthResponse;
        setHealth(data);
        setConnectionState('connected');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }

        setConnectionState('disconnected');
      }
    }

    void checkHealth();

    return () => controller.abort();
  }, []);

  const stateStyles = {
    checking: 'bg-amber-100 text-amber-800 ring-amber-200',
    connected: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
    disconnected: 'bg-rose-100 text-rose-800 ring-rose-200',
  };

  const stateLabels = {
    checking: 'Checking connection',
    connected: 'Services connected',
    disconnected: 'Connection unavailable',
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-12 text-slate-100">
      <section className="w-full max-w-2xl rounded-3xl border border-slate-800 bg-slate-900 p-8 shadow-2xl shadow-cyan-950/30 sm:p-12">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-cyan-400">
          Ecomfy
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Call distribution system
        </h1>
        <p className="mt-4 max-w-xl text-slate-400">
          The project foundation is ready. This page verifies communication
          between the React client, NestJS API, and PostgreSQL database.
        </p>

        <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-950/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-500">Environment status</p>
              <p className="mt-1 font-medium">API and database</p>
            </div>
            <span
              className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${stateStyles[connectionState]}`}
            >
              {stateLabels[connectionState]}
            </span>
          </div>
          {health && (
            <p className="mt-5 border-t border-slate-800 pt-5 text-sm text-slate-500">
              Last response: {new Date(health.timestamp).toLocaleString()}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export default App;

