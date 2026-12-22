import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight, Info } from 'lucide-react';
import { ConnectionStatus } from '@/components/ConnectionStatus';
import { SERVICE_ITEMS } from '@/lib/services';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Welcome to the Retailer Portal
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
          This dashboard provides your central workspace for Padmavati retailer services, backend
          connectivity status, and upcoming module navigation.
        </p>
      </div>

      <ConnectionStatus />

      <section aria-labelledby="services-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 id="services-heading" className="text-base font-semibold text-slate-900">
              Service Shortcuts
            </h3>
            <p className="text-sm text-slate-600">
              Quick links to planned retailer modules inside the portal.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {SERVICE_ITEMS.length} routes scaffolded
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {SERVICE_ITEMS.map((service) => {
            const Icon = service.icon;
            return (
              <Link
                key={service.href}
                href={service.href}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 hover:bg-slate-50/50 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors group-hover:border-blue-200 group-hover:bg-blue-50 group-hover:text-blue-700"
                      aria-hidden="true"
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 text-slate-400 transition-colors group-hover:text-blue-700"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-900">{service.label}</h4>
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {service.description}
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    Coming Soon
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-slate-400" aria-hidden="true" />
        <p className="leading-relaxed">
          Account balances, live transaction metrics, and operational reports are not displayed yet.
          They will be connected once the corresponding backend endpoints are implemented.
        </p>
      </section>
    </div>
  );
}
