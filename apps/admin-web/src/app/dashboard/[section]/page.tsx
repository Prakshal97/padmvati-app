import KycManagement from '@/components/kyc/KycManagement';
import UserManagement from '@/components/users/UserManagement';
import CommissionManagement from '@/components/commissions/CommissionManagement';
import ReportingDashboard from '@/components/reporting/ReportingDashboard';
import { notFound } from 'next/navigation';
import { ArrowRight, Clock3 } from 'lucide-react';
import { navigationItems } from '@/lib/navigation';

export default async function ModulePage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;

  const item = navigationItems.find(
    (nav) => nav.href === `/dashboard/${section}`
  );

  if (!item || item.href === '/dashboard') {
    notFound();
  }

  const Icon = item.icon;
  if (section === 'users') {
  return <UserManagement />;
  }
  if (section === 'kyc') {
    return <KycManagement />;
  }
  if (section === 'commissions') {
    return <CommissionManagement />;
  }
  if (section === 'reports' || section === 'analytics') {
    return <ReportingDashboard />;
  }

  return (
    <main className="space-y-8 p-5 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-light-blue text-navy">
            <Icon size={25} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-ink">
              {item.label}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {item.description}
            </p>
          </div>
        </div>

        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
          <Clock3 size={14} />
          Coming Soon
        </span>
      </div>

      <section className="rounded-xl border border-line bg-white p-8 sm:p-12">
        <div className="mx-auto flex max-w-lg flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-light-blue text-brand-blue">
            <Icon size={32} />
          </div>

          <h2 className="mt-6 text-xl font-semibold text-ink">
            {item.label} Module
          </h2>

          <p className="mt-3 text-sm leading-6 text-ink-muted">
            This module is part of the Padmavati Admin Portal.
            Its functionality is currently under development
            and will be available in an upcoming phase.
          </p>

          <div className="mt-7 flex items-center gap-2 rounded-lg bg-canvas px-4 py-3 text-sm text-ink-muted">
            <Clock3 size={16} />
            Development in progress
          </div>

          <a
            href="/dashboard"
            className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-brand-blue hover:text-navy"
          >
            Back to Dashboard
            <ArrowRight size={16} />
          </a>
        </div>
      </section>
    </main>
  );
}
