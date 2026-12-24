'use client';

import {
  AlertCircle,
  ArrowDownLeft,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type {
  WalletPagination,
  WalletTransactionItem,
  WalletTransactionStatus,
} from '@/lib/api';
import {
  formatPaiseToInr,
  formatTransactionDateTime,
  formatTransactionStatusLabel,
  formatTransactionTypeLabel,
} from '@/lib/format';

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

interface WalletTransactionsTableProps {
  transactions: WalletTransactionItem[];
  pagination: WalletPagination | null;
  pageSize: number;
  isLoading: boolean;
  walletNotFound: boolean;
  errorMessage: string | null;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  onRetry: () => void;
}

function getStatusBadgeClass(status: WalletTransactionStatus): string {
  switch (status) {
    case 'SUCCESS':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'PENDING':
    case 'INITIATED':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'FAILED':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    case 'REVERSED':
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

function formatShortId(id: string): string {
  if (id.length <= 13) {
    return id;
  }
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

export function WalletTransactionsTable({
  transactions,
  pagination,
  pageSize,
  isLoading,
  walletNotFound,
  errorMessage,
  onPageChange,
  onPageSizeChange,
  onRetry,
}: WalletTransactionsTableProps) {
  const currentPage = pagination?.currentPage ?? 1;
  const totalPages = pagination?.totalPages ?? 0;
  const totalRecords = pagination?.totalRecords ?? 0;

  const isFirstPage = currentPage <= 1;
  const isLastPage = totalPages === 0 || currentPage >= totalPages;

  return (
    <section
      aria-labelledby="wallet-transactions-heading"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-0.5">
          <h3
            id="wallet-transactions-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            Transaction History
          </h3>
          <p className="text-xs text-slate-500">
            {totalRecords > 0
              ? `${totalRecords.toLocaleString('en-IN')} total ${totalRecords === 1 ? 'record' : 'records'}`
              : 'Wallet ledger transactions ordered newest first'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="wallet-page-size" className="text-xs font-medium text-slate-600">
            Rows per page
          </label>
          <select
            id="wallet-page-size"
            value={pageSize}
            disabled={isLoading || walletNotFound}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading && transactions.length === 0 ? (
        <div
          role="status"
          className="flex flex-col items-center justify-center px-6 py-16 text-slate-500"
        >
          <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
          <p className="text-sm font-medium">Loading transactions...</p>
        </div>
      ) : walletNotFound ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500"
            aria-hidden="true"
          >
            <Inbox className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">No wallet found</p>
          <p className="mt-1 max-w-sm text-sm text-slate-600">
            Transaction history will appear once a wallet is initialized for this account.
          </p>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center px-6 py-14 text-center"
        >
          <div
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600"
            aria-hidden="true"
          >
            <AlertCircle className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">Unable to load transactions</p>
          <p className="mt-1 max-w-md text-sm text-slate-600">{errorMessage}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : transactions.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <div
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500"
            aria-hidden="true"
          >
            <Inbox className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">No transactions yet</p>
          <p className="mt-1 max-w-sm text-sm text-slate-600">
            There are no wallet transactions recorded for this account.
          </p>
        </div>
      ) : (
        <div className="relative">
          {isLoading ? (
            <div
              role="status"
              aria-label="Loading page"
              className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]"
            >
              <Loader2 className="h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3 sm:px-6">
                    Transaction ID
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Type
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Description
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Amount
                  </th>
                  <th scope="col" className="px-5 py-3 text-right sm:px-6">
                    Date &amp; Time
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {transactions.map((txn) => {
                  const isKnownCredit = txn.type === 'MOCK_CREDIT';

                  return (
                    <tr
                      key={txn.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5 sm:px-6">
                        <span
                          title={txn.id}
                          className="font-mono text-xs text-slate-700"
                        >
                          {formatShortId(txn.id)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                            isKnownCredit
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isKnownCredit ? (
                            <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                          ) : null}
                          {formatTransactionTypeLabel(txn.type)}
                        </span>
                      </td>

                      <td className="max-w-xs px-4 py-3.5 text-slate-600">
                        <span className="line-clamp-2 text-xs leading-relaxed">
                          {txn.description && txn.description.trim().length > 0
                            ? txn.description
                            : '—'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadgeClass(txn.status)}`}
                        >
                          {formatTransactionStatusLabel(txn.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={`text-sm font-semibold tabular-nums ${
                            isKnownCredit ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isKnownCredit ? '+' : ''}
                          {formatPaiseToInr(txn.amountInPaise)}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right text-xs whitespace-nowrap tabular-nums text-slate-500 sm:px-6">
                        {formatTransactionDateTime(txn.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!walletNotFound && !errorMessage && totalRecords > 0 ? (
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-slate-600 tabular-nums">
            Page <span className="font-semibold text-slate-900">{currentPage}</span> of{' '}
            <span className="font-semibold text-slate-900">{totalPages}</span>
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(currentPage - 1)}
              disabled={isFirstPage || isLoading}
              aria-label="Previous page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>

            <button
              type="button"
              onClick={() => onPageChange(currentPage + 1)}
              disabled={isLastPage || isLoading}
              aria-label="Next page"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
