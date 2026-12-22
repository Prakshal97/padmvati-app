'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { ApiError, checkHealth } from '@/lib/api';

type ConnectionState = 'checking' | 'connected' | 'disconnected';

interface StatusSnapshot {
  state: ConnectionState;
  detail: string;
  lastCheckedAt: string | null;
}

export function ConnectionStatus() {
  const [snapshot, setSnapshot] = useState<StatusSnapshot>({
    state: 'checking',
    detail: 'Checking backend health endpoint...',
    lastCheckedAt: null,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const runHealthCheck = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setSnapshot((prev) => ({
      state: 'checking',
      detail: 'Checking backend health endpoint...',
      lastCheckedAt: prev.lastCheckedAt,
    }));

    try {
      const result = await checkHealth(controller.signal);
      if (controller.signal.aborted) {
        return;
      }

      if (result.status === 'ok') {
        setSnapshot({
          state: 'connected',
          detail: 'Backend API is reachable and responded with status ok.',
          lastCheckedAt: new Date().toLocaleTimeString(),
        });
      } else {
        setSnapshot({
          state: 'disconnected',
          detail: 'Backend returned an unexpected health response.',
          lastCheckedAt: new Date().toLocaleTimeString(),
        });
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      const message =
        error instanceof ApiError
          ? error.message
          : 'Unable to connect to the backend health endpoint.';

      setSnapshot({
        state: 'disconnected',
        detail: message,
        lastCheckedAt: new Date().toLocaleTimeString(),
      });
    }
  }, []);

  useEffect(() => {
    void runHealthCheck();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [runHealthCheck]);

  const badgeStyles =
    snapshot.state === 'connected'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : snapshot.state === 'disconnected'
        ? 'border-rose-200 bg-rose-50 text-rose-700'
        : 'border-slate-200 bg-slate-100 text-slate-700';

  const label =
    snapshot.state === 'connected'
      ? 'Connected'
      : snapshot.state === 'disconnected'
        ? 'Disconnected'
        : 'Checking...';

  return (
    <section
      aria-label="Backend connection status"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-semibold text-slate-900">Backend Connection Status</h2>
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStyles}`}
            >
              {snapshot.state === 'checking' ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <span
                  className={`h-2 w-2 rounded-full ${
                    snapshot.state === 'connected' ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                  aria-hidden="true"
                />
              )}
              {label}
            </span>
          </div>
          <p className="text-sm text-slate-600">{snapshot.detail}</p>
          <p className="text-xs text-slate-400">
            Endpoint: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">GET /health</code>
            {snapshot.lastCheckedAt ? (
              <span className="ml-2">Last checked at {snapshot.lastCheckedAt}</span>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void runHealthCheck()}
          disabled={snapshot.state === 'checking'}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${snapshot.state === 'checking' ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>
    </section>
  );
}
