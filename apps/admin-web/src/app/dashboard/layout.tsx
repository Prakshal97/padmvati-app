
'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, X, Bell } from 'lucide-react';

import { navigationItems } from '@/lib/navigation';
import { useAuth } from '@/lib/auth';
import PadmavatiLogo from '@/components/brand/PadmavatiLogo';

function DashboardContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
const { session, isAuthenticated, isReady, logout } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

useEffect(() => {
  if (isReady && !isAuthenticated) {
    router.replace('/');
  }
}, [isReady, isAuthenticated, router]);

if (!isReady || !isAuthenticated) return null;

  const userName = session?.user.name || 'Admin User';
  const phone = session?.user.phone || 'Administrator';

  function handleLogout() {
    logout();
    router.replace('/');
  }

  const currentPage =
    navigationItems.find((item) => item.href === pathname)?.label ||
    'Dashboard Overview';

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#1E3A5F] text-white lg:flex">
        <div className="flex h-16 items-center border-b border-white/10 px-5">
          <PadmavatiLogo light />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition ${
                  active
                    ? 'bg-white/15 text-white'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon size={19} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xs font-semibold">
              AD
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{userName}</p>
              <p className="truncate text-xs text-white/65">{phone}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-3 text-sm hover:bg-white/10"
          >
            <LogOut size={17} />
            Logout
          </button>
        </div>
      </aside>

      {isOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setIsOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 bg-[#1E3A5F] p-5 text-white">
            <div className="flex items-center justify-between">
              <PadmavatiLogo light />
              <button onClick={() => setIsOpen(false)} aria-label="Close menu">
                <X />
              </button>
            </div>

            <nav className="mt-8 space-y-2">
              {navigationItems.map((item) => {
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-white/10"
                  >
                    <Icon size={19} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <button
              onClick={handleLogout}
              className="mt-8 flex w-full items-center gap-2 rounded-lg border border-white/20 p-3"
            >
              <LogOut size={17} />
              Logout
            </button>
          </aside>
        </div>
      )}

      <div className="min-h-screen lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-line bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-ink hover:bg-canvas lg:hidden"
            >
              <Menu size={20} />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
                {currentPage}
              </h1>
              <p className="mt-0.5 hidden text-xs text-ink-muted sm:block">
                Padmavati Admin Portal / {currentPage}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <div
              title="Notifications"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-canvas text-ink-muted"
            >
              <Bell size={18} />
            </div>

            <div className="hidden h-7 w-px bg-line sm:block" />

            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-light-blue text-xs font-semibold text-navy">
                AD
              </div>
              <div className="hidden sm:block">
                <p className="text-sm font-medium text-ink">{userName}</p>
                <p className="text-xs text-ink-muted">Administrator</p>
              </div>
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <DashboardContent>{children}</DashboardContent>
    </Suspense>
  );
}
