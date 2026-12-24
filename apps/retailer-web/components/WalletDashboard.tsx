'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  fetchWalletBalance,
  fetchWalletTransactions,
  type WalletBalanceResponse,
  type WalletPagination,
  type WalletTransactionItem,
} from '@/lib/api';
import { clearAccessToken, getAccessToken } from '@/lib/auth';
import { WalletBalanceCard } from './WalletBalanceCard';
import { WalletTransactionsTable } from './WalletTransactionsTable';

const DEFAULT_PAGE_SIZE = 10;

export function WalletDashboard() {
  const router = useRouter();

  const [balance, setBalance] = useState<WalletBalanceResponse | null>(null);
  const [isBalanceLoading, setIsBalanceLoading] = useState(true);
  const [isBalanceRefreshing, setIsBalanceRefreshing] = useState(false);
  const [balanceWalletNotFound, setBalanceWalletNotFound] = useState(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [balanceUpdatedAt, setBalanceUpdatedAt] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<WalletTransactionItem[]>([]);
  const [pagination, setPagination] = useState<WalletPagination | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isTxnLoading, setIsTxnLoading] = useState(true);
  const [txnWalletNotFound, setTxnWalletNotFound] = useState(false);
  const [txnError, setTxnError] = useState<string | null>(null);

  const balanceAbortRef = useRef<AbortController | null>(null);
  const balanceInFlightRef = useRef(false);
  const txnAbortRef = useRef<AbortController | null>(null);

  const redirectToLogin = useCallback(() => {
    clearAccessToken();
    router.replace('/login');
  }, [router]);

  const loadBalance = useCallback(
    async (options?: { isManualRefresh?: boolean }) => {
      if (balanceInFlightRef.current) {
        return;
      }

      const token = getAccessToken();
      if (!token) {
        redirectToLogin();
        return;
      }

      balanceAbortRef.current?.abort();
      const controller = new AbortController();
      balanceAbortRef.current = controller;
      balanceInFlightRef.current = true;

      if (options?.isManualRefresh) {
        setIsBalanceRefreshing(true);
      } else {
        setIsBalanceLoading(true);
      }
      setBalanceError(null);

      try {
        const result = await fetchWalletBalance(token, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setBalance(result);
        setBalanceWalletNotFound(false);
        setBalanceUpdatedAt(new Date().toLocaleTimeString());
      } catch (error) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          redirectToLogin();
          return;
        }
        if (error instanceof ApiError && error.status === 404) {
          setBalance(null);
          setBalanceWalletNotFound(true);
          setBalanceError(null);
          return;
        }
        setBalanceError(
          error instanceof ApiError
            ? error.message
            : 'Unable to fetch wallet balance right now.',
        );
      } finally {
        if (balanceAbortRef.current === controller) {
          balanceInFlightRef.current = false;
        }
        if (!controller.signal.aborted) {
          setIsBalanceLoading(false);
          setIsBalanceRefreshing(false);
        }
      }
    },
    [redirectToLogin],
  );

  const loadTransactions = useCallback(
    async (targetPage: number, targetLimit: number) => {
      const token = getAccessToken();
      if (!token) {
        redirectToLogin();
        return;
      }

      txnAbortRef.current?.abort();
      const controller = new AbortController();
      txnAbortRef.current = controller;

      setIsTxnLoading(true);
      setTxnError(null);

      try {
        const result = await fetchWalletTransactions(
          token,
          { page: targetPage, limit: targetLimit },
          controller.signal,
        );
        if (controller.signal.aborted) {
          return;
        }
        setTransactions(result.data);
        setPagination(result.pagination);
        setTxnWalletNotFound(false);
      } catch (error) {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          redirectToLogin();
          return;
        }
        if (error instanceof ApiError && error.status === 404) {
          setTransactions([]);
          setPagination(null);
          setTxnWalletNotFound(true);
          setTxnError(null);
          return;
        }
        setTxnError(
          error instanceof ApiError
            ? error.message
            : 'Unable to fetch wallet transactions right now.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsTxnLoading(false);
        }
      }
    },
    [redirectToLogin],
  );

  useEffect(() => {
    void loadBalance();
    return () => {
      balanceAbortRef.current?.abort();
      balanceInFlightRef.current = false;
    };
  }, [loadBalance]);

  useEffect(() => {
    void loadTransactions(page, pageSize);
    return () => {
      txnAbortRef.current?.abort();
    };
  }, [loadTransactions, page, pageSize]);

  // Refresh the balance automatically when the user returns to this browser tab.
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void loadBalance({ isManualRefresh: true });
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadBalance]);

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || isTxnLoading) {
      return;
    }
    if (pagination && pagination.totalPages > 0 && nextPage > pagination.totalPages) {
      return;
    }
    setPage(nextPage);
  }

  function handlePageSizeChange(nextSize: number) {
    if (nextSize === pageSize || isTxnLoading) {
      return;
    }
    setPage(1);
    setPageSize(nextSize);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Wallet</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
          View your current retailer wallet balance and browse wallet transaction history.
        </p>
      </div>

      <WalletBalanceCard
        balance={balance}
        isLoading={isBalanceLoading}
        isRefreshing={isBalanceRefreshing}
        walletNotFound={balanceWalletNotFound}
        errorMessage={balanceError}
        lastUpdatedAt={balanceUpdatedAt}
        onRefresh={() => void loadBalance({ isManualRefresh: true })}
      />

      <WalletTransactionsTable
        transactions={transactions}
        pagination={pagination}
        pageSize={pageSize}
        isLoading={isTxnLoading}
        walletNotFound={txnWalletNotFound}
        errorMessage={txnError}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onRetry={() => void loadTransactions(page, pageSize)}
      />
    </div>
  );
}
