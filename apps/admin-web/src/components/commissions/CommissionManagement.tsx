'use client';

import { useCallback, useEffect, useState } from 'react';
import { Percent, Plus, RefreshCw, X } from 'lucide-react';

import { useAuth } from '@/lib/auth';
import {
  createCommissionRule,
  getCommissionRules,
  updateCommissionRule,
} from '@/lib/api';

import type {
  CommissionRule,
  CommissionRuleValue,
  CommissionType,
  ServiceType,
} from '@/types';

const serviceTypes: ServiceType[] = ['RECHARGE', 'BBPS', 'DMT', 'AEPS'];

const commissionTypes: CommissionType[] = [
  'PERCENTAGE',
  'FIXED',
  'SLAB',
];

const defaultSlabs = JSON.stringify(
  [
    {
      fromPaise: 0,
      toPaise: 100000,
      kind: 'FIXED',
      amountPaise: 500,
    },
    {
      fromPaise: 100000,
      toPaise: null,
      kind: 'PERCENTAGE',
      percent: 2.5,
    },
  ],
  null,
  2
);

export default function CommissionManagement() {
  const { session, isReady } = useAuth();

  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [serviceFilter, setServiceFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState<CommissionRule | null>(null);

  const [serviceType, setServiceType] = useState<ServiceType>('RECHARGE');
  const [type, setType] = useState<CommissionType>('PERCENTAGE');
  const [percent, setPercent] = useState('2.5');
  const [amount, setAmount] = useState('5');
  const [slabsJson, setSlabsJson] = useState(defaultSlabs);

  const loadRules = useCallback(async () => {
    if (!session?.accessToken) return;

    setLoading(true);
    setError('');

    try {
      const result = await getCommissionRules(
        session.accessToken,
        serviceFilter ? serviceFilter as ServiceType : undefined
      );

      setRules(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load commission rules.'
      );
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken, serviceFilter]);

  useEffect(() => {
    if (isReady && session?.accessToken) {
      void loadRules();
    }
  }, [isReady, session?.accessToken, loadRules]);

  function resetForm() {
    setShowForm(false);
    setEditingRule(null);
    setServiceType('RECHARGE');
    setType('PERCENTAGE');
    setPercent('2.5');
    setAmount('5');
    setSlabsJson(defaultSlabs);
    setError('');
  }

  function openCreateForm() {
    resetForm();
    setShowForm(true);
  }

  function openEditForm(rule: CommissionRule) {
    setEditingRule(rule);
    setServiceType(rule.serviceType);
    setType(rule.type);

    if (rule.type === 'PERCENTAGE' && 'percent' in rule.value) {
      setPercent(String(rule.value.percent));
    } else if (rule.type === 'FIXED' && 'amountPaise' in rule.value) {
      setAmount(String(rule.value.amountPaise / 100));
    } else if (rule.type === 'SLAB' && 'slabs' in rule.value) {
      setSlabsJson(JSON.stringify(rule.value.slabs, null, 2));
    }

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function buildValue(): CommissionRuleValue {
    if (type === 'PERCENTAGE') {
      const value = Number(percent);

      if (!Number.isFinite(value) || value <= 0 || value > 100) {
        throw new Error('Percentage must be greater than 0 and at most 100.');
      }

      if (Math.round(value * 100) !== value * 100) {
        throw new Error('Percentage can have at most 2 decimal places.');
      }

      return { percent: value };
    }

    if (type === 'FIXED') {
      const rupees = Number(amount);

      if (!Number.isFinite(rupees) || rupees < 0) {
        throw new Error('Enter a valid non-negative amount.');
      }

      const paise = Math.round(rupees * 100);

      if (!Number.isSafeInteger(paise)) {
        throw new Error('Amount is too large or has invalid decimal places.');
      }

      if (Math.abs(rupees * 100 - paise) > 0.000001) {
        throw new Error('Amount can have at most 2 decimal places.');
      }

      return { amountPaise: paise };
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(slabsJson);
    } catch {
      throw new Error('Invalid JSON. Please check your slab configuration.');
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('SLAB value must contain a non-empty slabs array.');
    }

    return { slabs: parsed } as CommissionRuleValue;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!session?.accessToken) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const value = buildValue();

      if (editingRule) {
        await updateCommissionRule(
          editingRule.id,
          { type, value },
          session.accessToken
        );

        setSuccess('Commission rule updated successfully.');
      } else {
        await createCommissionRule(
          { serviceType, type, value },
          session.accessToken
        );

        setSuccess('Commission rule created successfully.');
      }

      resetForm();
      await loadRules();
      setSuccess(
        editingRule
          ? 'Commission rule updated successfully.'
          : 'Commission rule created successfully.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save commission rule.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(rule: CommissionRule) {
    if (!session?.accessToken) return;

    setUpdatingId(rule.id);
    setError('');
    setSuccess('');

    try {
      await updateCommissionRule(
        rule.id,
        { isActive: !rule.isActive },
        session.accessToken
      );

      await loadRules();
      setSuccess(
        rule.isActive
          ? 'Commission rule deactivated.'
          : 'Commission rule activated. Other active rules for this service may have been deactivated.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update rule status.'
      );
    } finally {
      setUpdatingId(null);
    }
  }

  function formatValue(rule: CommissionRule) {
    if (rule.type === 'PERCENTAGE' && 'percent' in rule.value) {
      return `${rule.value.percent}%`;
    }

    if (rule.type === 'FIXED' && 'amountPaise' in rule.value) {
      return `₹${(rule.value.amountPaise / 100).toFixed(2)}`;
    }

    if (rule.type === 'SLAB' && 'slabs' in rule.value) {
      return `${rule.value.slabs.length} slab(s)`;
    }

    return '—';
  }

  if (!isReady || loading) {
    return (
      <main className="p-8 text-center text-sm text-ink-muted">
        Loading commission rules...
      </main>
    );
  }

  return (
    <main className="space-y-6 p-5 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">
            Commission Management
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Create, view and manage commission rules for different services.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadRules()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"
          >
            <Plus size={16} />
            Add Rule
          </button>
        </div>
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

      {showForm && (
        <section className="rounded-xl border border-line bg-white p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-ink">
                {editingRule ? 'Edit Commission Rule' : 'Create Commission Rule'}
              </h3>
              <p className="mt-1 text-xs text-ink-muted">
                Configure the commission type and its value.
              </p>
            </div>

            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg p-2 text-ink-muted hover:bg-canvas"
              aria-label="Close form"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-ink">
                Service Type
                <select
                  value={serviceType}
                  onChange={(event) =>
                    setServiceType(event.target.value as ServiceType)
                  }
                  disabled={Boolean(editingRule)}
                  className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5 disabled:bg-canvas"
                >
                  {serviceTypes.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium text-ink">
                Commission Type
                <select
                  value={type}
                  onChange={(event) =>
                    setType(event.target.value as CommissionType)
                  }
                  className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2.5"
                >
                  {commissionTypes.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>

            {type === 'PERCENTAGE' && (
              <label className="block text-sm font-medium text-ink">
                Commission Percentage (%)
                <input
                  type="number"
                  min="0.01"
                  max="100"
                  step="0.01"
                  required
                  value={percent}
                  onChange={(event) => setPercent(event.target.value)}
                  placeholder="Example: 2.5"
                  className="mt-2 w-full rounded-lg border border-line px-3 py-2.5"
                />
              </label>
            )}

            {type === 'FIXED' && (
              <label className="block text-sm font-medium text-ink">
                Fixed Commission Amount (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Example: 5.00"
                  className="mt-2 w-full rounded-lg border border-line px-3 py-2.5"
                />
                <span className="mt-1 block text-xs text-ink-muted">
                  Amount will automatically be converted into paise for the API.
                </span>
              </label>
            )}

            {type === 'SLAB' && (
              <label className="block text-sm font-medium text-ink">
                Slab Configuration (JSON)
                <textarea
                  required
                  rows={12}
                  value={slabsJson}
                  onChange={(event) => setSlabsJson(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-line px-3 py-3 font-mono text-xs"
                />
                <span className="mt-2 block text-xs text-ink-muted">
                  Use fromPaise, toPaise, kind, and either amountPaise or percent.
                  Use null for the final slab's toPaise.
                </span>
              </label>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-brand-blue px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingRule
                    ? 'Save Changes'
                    : 'Create Rule'}
              </button>

              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-line px-5 py-2.5 text-sm font-medium text-ink hover:bg-canvas"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-line bg-white">
        <div className="flex flex-col gap-4 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-brand-blue">
              <Percent size={20} />
            </div>
            <div>
              <p className="font-semibold text-ink">Commission Rules</p>
              <p className="text-xs text-ink-muted">
                {rules.length} rules found
              </p>
            </div>
          </div>

          <select
            value={serviceFilter}
            onChange={(event) => setServiceFilter(event.target.value)}
            className="rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
            aria-label="Filter by service type"
          >
            <option value="">All Services</option>
            {serviceTypes.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>

        {rules.length === 0 ? (
          <p className="p-8 text-center text-sm text-ink-muted">
            No commission rules found. Use Add Rule to create one.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-canvas text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-5 py-4 font-semibold">Service</th>
                  <th className="px-5 py-4 font-semibold">Type</th>
                  <th className="px-5 py-4 font-semibold">Value</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 font-semibold">Created</th>
                  <th className="px-5 py-4 font-semibold">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {rules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-canvas/60">
                    <td className="px-5 py-4 font-semibold text-ink">
                      {rule.serviceType}
                    </td>

                    <td className="px-5 py-4 text-ink">
                      {rule.type}
                    </td>

                    <td className="px-5 py-4 text-ink">
                      {formatValue(rule)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          rule.isActive
                            ? 'bg-green-50 text-green-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {rule.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-ink-muted">
                      {new Date(rule.createdAt).toLocaleDateString()}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditForm(rule)}
                          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={updatingId === rule.id}
                          onClick={() => void handleStatusChange(rule)}
                          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50"
                        >
                          {updatingId === rule.id
                            ? 'Updating...'
                            : rule.isActive
                              ? 'Deactivate'
                              : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
