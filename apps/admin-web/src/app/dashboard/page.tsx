
'use client';
import StatusCard from '@/components/dashboard/StatusCard';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';

import { navigationItems } from '@/lib/navigation';
import { checkBackendHealth } from '@/lib/api';

export default function DashboardPage() {
  const [status, setStatus] = useState<'checking' | 'connected' | 'disconnected'>('checking');
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const runHealthCheck = useCallback(async () => {
    setStatus('checking');

    const connected = await checkBackendHealth();

    setStatus(connected ? 'connected' : 'disconnected');
    setLastCheckedAt(
      new Date().toLocaleTimeString()
    );
  }, []);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  return (
    <main className="space-y-8 p-5 sm:p-8">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          Welcome back, Admin
        </h2>
        <p className="text-sm text-ink-muted">
          Manage and monitor the Padmavati platform from one place.
        </p>
      </div>

      <StatusCard
  title="Backend Connection"
  endpoint="/health"
  status={status}
  lastCheckedAt={lastCheckedAt}
  onRetry={() => void runHealthCheck()}
/>

      <section className="space-y-4">
        <div>
          <h3 className="text-base font-semibold text-ink">
            Platform Modules
          </h3>
          <p className="text-sm text-ink-muted">
            Navigate to scaffolded admin sections scheduled for upcoming phases.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {navigationItems
            .filter((module) => module.href !== '/dashboard')
            .map((module) => {
              const Icon = module.icon;

              return (
                <Link
                  key={module.href}
                  href={module.href}
                  className="group flex flex-col justify-between rounded-xl border border-line bg-white p-5 transition hover:border-brand-blue/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
                >
                  <div className="space-y-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-light-blue text-navy">
                      <Icon size={21} />
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-ink">
                        {module.label}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {module.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs font-medium text-brand-blue">
                    <span>Coming soon</span>
                    <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              );
            })}
        </div>
      </section>
    </main>
  );
}
