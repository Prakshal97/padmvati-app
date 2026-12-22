'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ApiError, fetchCurrentUser, type UserProfile } from '@/lib/api';
import { clearAccessToken, getAccessToken } from '@/lib/auth';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'redirecting'>(
    'checking',
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoadingUser, setIsLoadingUser] = useState(false);

  const handleLogout = useCallback(() => {
    clearAccessToken();
    setUser(null);
    setAuthState('redirecting');
    router.replace('/login');
  }, [router]);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setAuthState('redirecting');
      router.replace('/login');
      return;
    }

    setAuthState('authenticated');

    const controller = new AbortController();
    setIsLoadingUser(true);

    fetchCurrentUser(token, controller.signal)
      .then((profile) => {
        if (!controller.signal.aborted) {
          setUser(profile);
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          clearAccessToken();
          setUser(null);
          setAuthState('redirecting');
          router.replace('/login');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingUser(false);
        }
      });

    return () => controller.abort();
  }, [router]);

  if (authState !== 'authenticated') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-slate-600">
        <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
        <p className="text-sm font-medium">
          {authState === 'redirecting' ? 'Redirecting to sign in...' : 'Verifying session...'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <Header
          user={user}
          isLoadingUser={isLoadingUser}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          onLogout={handleLogout}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
