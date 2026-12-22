
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Server,
} from 'lucide-react';

type ConnectionStatus = 'checking' | 'connected' | 'disconnected';

interface StatusCardProps {
  title: string;
  endpoint: string;
  status: ConnectionStatus;
  errorMessage?: string | null;
  lastCheckedAt?: string | null;
  onRetry: () => void;
}

export default function StatusCard({
  title,
  endpoint,
  status,
  errorMessage,
  lastCheckedAt,
  onRetry,
}: StatusCardProps) {
  const isChecking = status === 'checking';
  const isConnected = status === 'connected';

  return (
    <section className="rounded-xl border border-line bg-white p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-light-blue text-navy">
            <Server size={21} />
          </div>

          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            <p className="text-sm text-ink-muted">
              Real-time health verification against the configured API endpoint.
            </p>
          </div>
        </div>

        <button
          onClick={onRetry}
          disabled={isChecking}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-navy hover:bg-light-blue disabled:opacity-50"
        >
          <RefreshCw size={14} className={isChecking ? 'animate-spin' : ''} />
          Check Again
        </button>
      </div>

      <div className="mt-6 flex flex-col gap-4 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {isChecking ? (
            <>
              <Loader2 className="shrink-0 animate-spin text-brand-blue" />
              <div>
                <p className="text-sm font-semibold text-ink">Checking connection...</p>
                <p className="text-xs text-ink-muted">Waiting for backend response.</p>
              </div>
            </>
          ) : isConnected ? (
            <>
              <CheckCircle2 className="shrink-0 text-green-600" />
              <div>
                <p className="text-sm font-semibold text-green-600">Connected</p>
                <p className="text-xs text-ink-muted">
                  Backend responded with expected health status (ok).
                </p>
              </div>
            </>
          ) : (
            <>
              <AlertCircle className="shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-semibold text-red-600">Connection unavailable</p>
                <p className="text-xs text-ink-muted">
                  {errorMessage || 'Unable to verify backend health.'}
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <span className="break-all font-mono text-ink">GET {endpoint}</span>
          {lastCheckedAt && <span>· Last checked {lastCheckedAt}</span>}
        </div>
      </div>
    </section>
  );
}
