'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { hasActiveSession } from '@/lib/auth';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    if (hasActiveSession()) {
      router.replace('/dashboard');
    } else {
      router.replace('/login');
    }
  }, [router]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-slate-600">
      <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
      <p className="text-sm font-medium">Loading Retailer Portal...</p>
    </main>
  );
}
