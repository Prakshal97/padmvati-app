
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  ShieldCheck,
  Store,
  MapPin,
  Phone,
  User,
} from 'lucide-react';

import { useAuth } from '@/lib/auth';
import { getRetailers, updateRetailerKyc } from '@/lib/api';
import type {
  KycStatus,
  RetailerWithUser,
} from '@/types';

type KycFilter = 'ALL' | KycStatus;

const filters: { label: string; value: KycFilter }[] = [
  { label: 'All Retailers', value: 'ALL' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Verified', value: 'VERIFIED' },
  { label: 'Rejected', value: 'REJECTED' },
];

function statusStyle(status: KycStatus) {
  switch (status) {
    case 'VERIFIED':
      return 'bg-green-50 text-green-700';
    case 'REJECTED':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-amber-50 text-amber-700';
  }
}

export default function KycManagement() {
  const { session, isReady } = useAuth();

  const [retailers, setRetailers] = useState<RetailerWithUser[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<KycFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedRetailer =
    retailers.find((retailer) => retailer.id === selectedId) ?? null;

  const loadRetailers = useCallback(async () => {
    if (!session?.accessToken) return;

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await getRetailers(
        session.accessToken,
        filter === 'ALL' ? undefined : filter
      );

      setRetailers(result);

      setSelectedId((currentId) => {
        if (currentId && result.some((item) => item.id === currentId)) {
          return currentId;
        }
        return result[0]?.id ?? null;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load retailer records.'
      );
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken, filter]);

  useEffect(() => {
    if (isReady && session?.accessToken) {
      void loadRetailers();
    }
  }, [isReady, session?.accessToken, loadRetailers]);

  async function handleKycAction(
    status: 'VERIFIED' | 'REJECTED'
  ) {
    if (!session?.accessToken || !selectedRetailer || updating) return;

    setUpdating(true);
    setError('');
    setSuccess('');

    try {
      const updated = await updateRetailerKyc(
        selectedRetailer.id,
        status,
        session.accessToken
      );

      if (filter === 'ALL') {
        setRetailers((current) =>
          current.map((item) =>
            item.id === updated.id
              ? { ...item, ...updated }
              : item
          )
        );
      } else {
        // The retailer no longer belongs in the current status filter.
        setRetailers((current) =>
          current.filter((item) => item.id !== updated.id)
        );
        setSelectedId(null);
      }

      setSuccess(
        `${selectedRetailer.shopName} has been ${
          status === 'VERIFIED' ? 'verified' : 'rejected'
        } successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update KYC status.'
      );
    } finally {
      setUpdating(false);
    }
  }

  if (!isReady || loading) {
    return (
      <main className="p-8 text-center text-sm text-ink-muted">
        Loading retailer records...
      </main>
    );
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">
            Retailer KYC Management
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Review retailer profiles and manage KYC verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRetailers()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50"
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

      {success && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          {success}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {filters.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setFilter(item.value)}
            className={`rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              filter === item.value
                ? 'bg-brand-blue text-white'
                : 'border border-line bg-white text-ink hover:bg-canvas'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex items-center justify-between border-b border-line p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-brand-blue">
                <Store size={20} />
              </div>
              <div>
                <p className="font-semibold text-ink">
                  Retailer Records
                </p>
                <p className="text-xs text-ink-muted">
                  {retailers.length} retailers found
                </p>
              </div>
            </div>
          </div>

          {retailers.length === 0 ? (
            <p className="p-8 text-center text-sm text-ink-muted">
              No retailers found for this filter.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {retailers.map((retailer) => (
                <button
                  key={retailer.id}
                  type="button"
                  onClick={() => setSelectedId(retailer.id)}
                  className={`w-full p-5 text-left transition hover:bg-canvas ${
                    selectedId === retailer.id ? 'bg-light-blue/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">
                        {retailer.shopName}
                      </p>
                      <p className="mt-1 text-sm text-ink-muted">
                        {retailer.user.name || 'Unnamed Retailer'}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        {retailer.user.phone}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(
                        retailer.kycStatus
                      )}`}
                    >
                      {retailer.kycStatus}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="h-fit rounded-xl border border-line bg-white">
          <div className="flex items-center gap-3 border-b border-line p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-brand-blue">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="font-semibold text-ink">
                Retailer Details
              </p>
              <p className="text-xs text-ink-muted">
                Review profile information
              </p>
            </div>
          </div>

          {selectedRetailer ? (
            <div className="space-y-5 p-5">
              <div>
                <p className="text-xs font-medium uppercase text-ink-muted">
                  Shop Name
                </p>
                <p className="mt-1 text-lg font-bold text-ink">
                  {selectedRetailer.shopName}
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex gap-3">
                  <User size={18} className="shrink-0 text-ink-muted" />
                  <div>
                    <p className="text-xs text-ink-muted">Owner Name</p>
                    <p className="text-sm font-medium text-ink">
                      {selectedRetailer.user.name || 'Not provided'}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Phone size={18} className="shrink-0 text-ink-muted" />
                  <div>
                    <p className="text-xs text-ink-muted">Phone Number</p>
                    <p className="text-sm font-medium text-ink">
                      {selectedRetailer.user.phone}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <MapPin size={18} className="shrink-0 text-ink-muted" />
                  <div>
                    <p className="text-xs text-ink-muted">Shop Address</p>
                    <p className="text-sm font-medium text-ink">
                      {selectedRetailer.address}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-line pt-5">
                <p className="mb-2 text-xs font-medium uppercase text-ink-muted">
                  Current KYC Status
                </p>
                <span
                  className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold ${statusStyle(
                    selectedRetailer.kycStatus
                  )}`}
                >
                  {selectedRetailer.kycStatus}
                </span>
              </div>

              {selectedRetailer.kycStatus === 'PENDING' && (
                <div className="grid grid-cols-2 gap-3 border-t border-line pt-5">
                  <button
                    type="button"
                    onClick={() => void handleKycAction('VERIFIED')}
                    disabled={updating}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-green-600 px-3 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    <CheckCircle2 size={17} />
                    {updating ? 'Updating...' : 'Verify'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleKycAction('REJECTED')}
                    disabled={updating}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <XCircle size={17} />
                    {updating ? 'Updating...' : 'Reject'}
                  </button>
                </div>
              )}

              {selectedRetailer.kycStatus !== 'PENDING' && (
                <p className="border-t border-line pt-4 text-sm text-ink-muted">
                  This retailer's KYC has already been reviewed.
                </p>
              )}
            </div>
          ) : (
            <p className="p-8 text-center text-sm text-ink-muted">
              Select a retailer from the list to view details.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
