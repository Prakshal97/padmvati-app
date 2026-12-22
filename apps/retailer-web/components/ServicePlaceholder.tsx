import Link from 'next/link';
import { ArrowLeft, Clock } from 'lucide-react';
import { SERVICE_ITEMS } from '@/lib/services';

interface ServicePlaceholderProps {
  href: string;
}

export function ServicePlaceholder({ href }: ServicePlaceholderProps) {
  const service = SERVICE_ITEMS.find((item) => item.href === href);

  if (!service) {
    return null;
  }

  const Icon = service.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              {service.label}
            </h2>
            {service.shortTitle ? (
              <span className="text-sm font-normal text-slate-500">({service.shortTitle})</span>
            ) : null}
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-600">{service.description}</p>
        </div>

        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          Coming Soon
        </span>
      </div>

      <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center sm:p-12">
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600"
          aria-hidden="true"
        >
          <Icon className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          {service.label} module is coming soon
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          This route is prepared as part of the Retailer Portal scaffold. Service workflows and
          backend integrations are not yet enabled.
        </p>

        <div className="mt-6">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}
