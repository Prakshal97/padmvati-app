'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Percent,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';

import { useAuth } from '@/lib/auth';
import {
  getReportingOverview,
  getReportingTransactions,
} from '@/lib/api';

import type {
  ReportingOverview,
  ReportingTransaction,
  ServiceType,
} from '@/types';

const serviceTypes: { value: ServiceType; label: string }[] = [
  { value: 'RECHARGE', label: 'Recharge' },
  { value: 'BBPS', label: 'Bill Payment' },
  { value: 'DMT', label: 'Domestic Money Transfer' },
  { value: 'AEPS', label: 'Aadhaar Enabled Payment System' },
];

const PAGE_SIZE = 20;

function formatCurrency(paise: string | number) {
  const rupees = Number(paise) / 100;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(rupees) ? rupees : 0);
}

function formatDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

function serviceLabel(type: string) {
  return serviceTypes.find((service) => service.value === type)?.label ?? type;
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Users;
}) {
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink-muted">{title}</p>
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-brand-blue">
          <Icon size={20} />
        </div>
      </div>
      <p className="mt-4 text-2xl font-bold text-ink">{value}</p>
      <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>
    </div>
  );
}

export default function ReportingDashboard() {
  const { session, isReady } = useAuth();

  const [overview, setOverview] = useState<ReportingOverview | null>(null);
  const [transactions, setTransactions] = useState<ReportingTransaction[]>([]);

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(true);
  const [error, setError] = useState('');

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const loadOverview = useCallback(async () => {
    if (!session?.accessToken) return;

    setOverviewLoading(true);
    setError('');

    try {
      const result = await getReportingOverview(session.accessToken);
      setOverview(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load reporting overview.'
      );
    } finally {
      setOverviewLoading(false);
    }
  }, [session?.accessToken]);

  const loadTransactions = useCallback(async () => {
    if (!session?.accessToken) return;

    if (from && to && from > to) {
      setError('The From date cannot be later than the To date.');
      setTableLoading(false);
      setTransactions([]);
      return;
    }

    setTableLoading(true);
    setError('');

    try {
      const result = await getReportingTransactions(session.accessToken, {
        page,
        limit: PAGE_SIZE,
        from: from || undefined,
        to: to || undefined,
        serviceType: serviceFilter
          ? serviceFilter as ServiceType
          : undefined,
      });

      setTransactions(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
      setPage(result.page);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load transactions.'
      );
      setTransactions([]);
    } finally {
      setTableLoading(false);
    }
  }, [session?.accessToken, page, from, to, serviceFilter]);

  useEffect(() => {
    if (isReady && session?.accessToken) {
      void loadOverview();
    }
  }, [isReady, session?.accessToken, loadOverview]);

  useEffect(() => {
    if (isReady && session?.accessToken) {
      void loadTransactions();
    }
  }, [isReady, session?.accessToken, loadTransactions]);

  function resetFilters() {
    setFrom('');
    setTo('');
    setServiceFilter('');
    setPage(1);
  }

  function refreshData() {
    void loadOverview();
    void loadTransactions();
  }

  if (!isReady || overviewLoading && tableLoading) {
    return (
      <main className="p-8 text-center text-sm text-ink-muted">
        Loading reporting dashboard...
      </main>
    );
  }

  const overviewDate = overview
    ? new Date(`${overview.date}T00:00:00+05:30`).toLocaleDateString('en-IN', {
        dateStyle: 'long',
        timeZone: 'Asia/Kolkata',
      })
    : '';

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">
            Reporting & Analytics
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Monitor retailer activity, transaction volume and commissions.
          </p>
          {overview && (
            <p className="mt-1 text-xs text-ink-muted">
              Today&apos;s overview: {overviewDate} · {overview.timezone}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={refreshData}
          disabled={overviewLoading || tableLoading}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Retailers"
          value={overview ? overview.totalRetailers.toLocaleString('en-IN') : '—'}
          subtitle="All registered retailers"
          icon={Users}
        />
        <StatCard
          title="Verified Retailers"
          value={overview ? overview.totalVerifiedRetailers.toLocaleString('en-IN') : '—'}
          subtitle="KYC verified retailers"
          icon={ShieldCheck}
        />
        <StatCard
          title="Transaction Volume"
          value={overview ? formatCurrency(overview.totalTransactionVolumeInPaise) : '—'}
          subtitle={overview
            ? `${overview.transactions.successfulCount.toLocaleString('en-IN')} successful transactions today`
            : 'Today'}
          icon={Wallet}
        />
        <StatCard
          title="Commission Paid"
          value={overview ? formatCurrency(overview.totalCommissionPaidInPaise) : '—'}
          subtitle="Recomputed from active rules today"
          icon={Percent}
        />
      </section>

      <section className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="border-b border-line p-5">
          <div className="mb-4">
            <h3 className="font-semibold text-ink">Transactions</h3>
            <p className="mt-1 text-xs text-ink-muted">
              Filter and review transaction records.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-sm font-medium text-ink">
              From Date
              <div className="relative mt-1">
                <CalendarDays
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                />
                <input
                  type="date"
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-line bg-white py-2.5 pl-9 pr-3 text-sm"
                />
              </div>
            </label>

            <label className="text-sm font-medium text-ink">
              To Date
              <div className="relative mt-1">
                <CalendarDays
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                />
                <input
                  type="date"
                  value={to}
                  onChange={(event) => {
                    setTo(event.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-line bg-white py-2.5 pl-9 pr-3 text-sm"
                />
              </div>
            </label>

            <label className="text-sm font-medium text-ink">
              Service Type
              <select
                value={serviceFilter}
                onChange={(event) => {
                  setServiceFilter(event.target.value);
                  setPage(1);
                }}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
              >
                <option value="">All Services</option>
                {serviceTypes.map((service) => (
                  <option key={service.value} value={service.value}>
                    {service.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                className="w-full rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <p className="text-sm text-ink-muted">
            {total.toLocaleString('en-IN')} transaction(s) found
          </p>
          <p className="text-xs text-ink-muted">
            Showing up to {PAGE_SIZE} records per page
          </p>
        </div>

        {tableLoading ? (
          <p className="p-8 text-center text-sm text-ink-muted">
            Loading transactions...
          </p>
        ) : transactions.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-muted">
            No transactions found for the selected filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-canvas text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-5 py-4 font-semibold">Date</th>
                  <th className="px-5 py-4 font-semibold">Retailer</th>
                  <th className="px-5 py-4 font-semibold">Phone</th>
                  <th className="px-5 py-4 font-semibold">Service</th>
                  <th className="px-5 py-4 font-semibold">Description</th>
                  <th className="px-5 py-4 font-semibold">Amount</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {transactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-canvas/60">
                    <td className="whitespace-nowrap px-5 py-4 text-ink-muted">
                      {formatDate(transaction.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-ink">
                        {transaction.retailer.name}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {transaction.retailer.shopName || 'No shop name'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-ink">
                      {transaction.retailer.phone}
                    </td>
                    <td className="px-5 py-4 text-ink">
                      {serviceLabel(transaction.type)}
                    </td>
                    <td className="max-w-[200px] truncate px-5 py-4 text-ink-muted">
                      {transaction.description || '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-ink">
                      {formatCurrency(transaction.amountInPaise)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          transaction.status === 'SUCCESS'
                            ? 'bg-green-50 text-green-700'
                            : transaction.status === 'FAILED'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {transaction.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">
            Page {page} of {Math.max(totalPages, 1)}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || tableLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              type="button"
              onClick={() => setPage((current) => current + 1)}
              disabled={page >= totalPages || tableLoading || totalPages === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
