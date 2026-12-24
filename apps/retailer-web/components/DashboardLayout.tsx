'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { ApiError, fetchCurrentUser, type UserProfile } from '@/lib/api';
import { clearAccessToken, getAccessToken } from '@/lib/auth';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

type AuthGuardState = 'checking' | 'authenticated' | 'redirecting' | 'error';

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const [authState, setAuthState] = useState<AuthGuardState>('checking');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleLogout = useCallback(() => {
    abortControllerRef.current?.abort();
    clearAccessToken();
    setUser(null);
    setValidationError(null);
    setAuthState('redirecting');
    router.replace('/login');
  }, [router]);

  const validateSession = useCallback(() => {
    abortControllerRef.current?.abort();

    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setValidationError(null);
      setAuthState('redirecting');
      router.replace('/login');
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setValidationError(null);
    setAuthState('checking');

    fetchCurrentUser(token, controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) {
          return;
        }
        setUser(profile);
        setAuthState('authenticated');
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }

        if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
          clearAccessToken();
          setUser(null);
          setValidationError(null);
          setAuthState('redirecting');
          router.replace('/login');
          return;
        }

        setUser(null);
        setValidationError(
          error instanceof ApiError
            ? error.message
            : 'Unable to validate your session right now. Please try again.',
        );
        setAuthState('error');
      });
  }, [router]);

  useEffect(() => {
    validateSession();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [validateSession]);

  if (authState === 'error') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
          <div
            className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600"
            aria-hidden="true"
          >
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="text-base font-semibold text-slate-900">Session verification failed</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {validationError ?? 'Could not reach the authentication server.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={validateSession}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Back to Sign In
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (authState !== 'authenticated') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-slate-600">
        <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
        <p className="text-sm font-medium">
          {authState === 'redirecting' ? 'Redirecting to sign in...' : 'Verifying session...'}
        </p>
      </main>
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
          isLoadingUser={false}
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
