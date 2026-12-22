'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, LogOut, Menu, UserRound } from 'lucide-react';
import type { UserProfile } from '@/lib/api';
import { getNavItemByPathname } from '@/lib/services';

interface HeaderProps {
  user: UserProfile | null;
  isLoadingUser: boolean;
  onOpenSidebar: () => void;
  onLogout: () => void;
}

export function Header({ user, isLoadingUser, onOpenSidebar, onLogout }: HeaderProps) {
  const pathname = usePathname();
  const activeItem = getNavItemByPathname(pathname);
  const isSubPage = activeItem.href !== '/dashboard';

  const displayName = user?.name || (isLoadingUser ? 'Loading...' : 'Retailer Session');
  const displayMeta = user?.phone
    ? `+91 ${user.phone}`
    : isLoadingUser
      ? 'Verifying profile'
      : 'Signed in';

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex">
            <span className="font-medium text-slate-600">Retailer Portal</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {isSubPage ? (
              <>
                <Link
                  href="/dashboard"
                  className="transition-colors hover:text-slate-800"
                >
                  Dashboard
                </Link>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span className="font-medium text-slate-700">{activeItem.label}</span>
              </>
            ) : (
              <span className="font-medium text-slate-700">Dashboard</span>
            )}
          </nav>
          <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-[17px]">
            {activeItem.label}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 sm:px-3">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600"
            aria-hidden="true"
          >
            <UserRound className="h-4 w-4" />
          </div>
          <div className="hidden min-w-0 sm:block">
            <div className="flex items-center gap-1.5">
              <p className="max-w-36 truncate text-xs font-semibold text-slate-900">
                {displayName}
              </p>
              {user?.role ? (
                <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-700">
                  {user.role}
                </span>
              ) : null}
            </div>
            <p className="truncate text-[11px] tabular-nums text-slate-500">{displayMeta}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
