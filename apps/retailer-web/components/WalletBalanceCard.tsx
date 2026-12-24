'use client';

import { AlertCircle, Loader2, RefreshCw, Wallet } from 'lucide-react';
import type { WalletBalanceResponse } from '@/lib/api';
import { formatPaiseToInr } from '@/lib/format';

interface WalletBalanceCardProps {
  balance: WalletBalanceResponse | null;
  isLoading: boolean;
  isRefreshing: boolean;
  walletNotFound: boolean;
  errorMessage: string | null;
  lastUpdatedAt: string | null;
  onRefresh: () => void;
}

export function WalletBalanceCard({
  balance,
  isLoading,
  isRefreshing,
  walletNotFound,
  errorMessage,
  lastUpdatedAt,
  onRefresh,
}: WalletBalanceCardProps) {
  const busy = isLoading || isRefreshing;

  return (
    <section
      aria-label="Wallet balance"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-7"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700"
            aria-hidden="true"
          >
            <Wallet className="h-5 w-5" />
          </div>

          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Available Wallet Balance
            </p>

            {isLoading && !balance ? (
              <div className="flex items-center gap-2 py-1 text-slate-500" role="status">
                <Loader2 className="h-5 w-5 animate-spin text-blue-700" aria-hidden="true" />
                <span className="text-sm font-medium">Loading balance...</span>
              </div>
            ) : walletNotFound ? (
              <div className="space-y-1">
                <p className="text-lg font-semibold text-slate-900">Wallet not initialized</p>
                <p className="text-sm text-slate-600">
                  No wallet record exists for this account yet.
                </p>
              </div>
            ) : errorMessage && !balance ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            ) : balance ? (
              <p
                className="text-3xl font-semibold tracking-tight tabular-nums text-slate-900 sm:text-4xl"
                aria-live="polite"
              >
                {formatPaiseToInr(balance.balanceInPaise)}
              </p>
            ) : null}

            {errorMessage && balance ? (
              <p role="alert" className="text-xs font-medium text-rose-600">
                Refresh failed: {errorMessage}
              </p>
            ) : null}

            <p className="text-xs text-slate-500">
              Source:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
                GET /wallet/me/balance
              </code>
              {lastUpdatedAt ? <span className="ml-2">Updated at {lastUpdatedAt}</span> : null}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          aria-label="Refresh wallet balance"
          className="inline-flex h-9 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {busy ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>
    </section>
  );
}
