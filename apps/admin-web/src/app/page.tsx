
'use client';

import { useAuth } from '@/lib/auth';
import { ENABLE_ADMIN_PREVIEW } from '@/lib/config';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, LockKeyhole } from 'lucide-react';  
import PadmavatiLogo from '@/components/brand/PadmavatiLogo';
import { requestOtp, verifyOtp, getCurrentUser } from '@/lib/api';
// import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  function handlePreview() {
  login({
    accessToken: 'development-preview-token',
    user: {
      id: 'preview-admin',
      phone: '0000000000',
      name: 'Preview Admin',
      role: 'ADMIN',
    },
  });

  router.push('/dashboard');
}

  async function handleRequestOtp() {
    setError('');

    if (!/^\d{10}$/.test(phone)) {
      setError('Enter a valid 10-digit phone number.');
      return;
    }

    setLoading(true);

    try {
      await requestOtp(phone);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin() {
    setError('');

    if (!/^\d{6}$/.test(otp)) {
      setError('Enter a valid 6-digit OTP.');
      return;
    }

    setLoading(true);

    try {
      const result = await verifyOtp(phone, otp);
      const user = await getCurrentUser(result.accessToken);

      if (user.role !== 'ADMIN') {
        setError('Access denied. Admin account required.');
        return;
      }

      login({
        accessToken: result.accessToken,
        user,
      });

      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-sm">
        <PadmavatiLogo />

        <div className="mt-10 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-light-blue text-brand-blue">
            <ShieldCheck size={30} />
          </div>

          <h1 className="mt-5 text-2xl font-bold text-navy">
            Admin Login
          </h1>

          <p className="mt-2 text-sm text-ink-muted">
            Sign in to access your administration dashboard.
          </p>
        </div>

        <div className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-ink">
              Phone Number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="Enter 10-digit phone number"
              disabled={otpSent || loading}
              className="w-full rounded-lg border border-line px-4 py-3 outline-none focus:border-brand-blue"
            />
          </div>

          {otpSent && (
            <div>
              <label className="mb-2 block text-sm font-medium text-ink">
                One-Time Password (OTP)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit OTP"
                className="w-full rounded-lg border border-line px-4 py-3 outline-none focus:border-brand-blue"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={otpSent ? handleLogin : handleRequestOtp}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-3 font-semibold text-white transition hover:bg-navy-hover disabled:opacity-60"
          >
            <LockKeyhole size={18} />
            {loading
              ? 'Please wait...'
              : otpSent
                ? 'Verify OTP & Login'
                : 'Request OTP'}
          </button>

          {otpSent && (
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtp('');
                setError('');
              }}
              className="w-full text-sm text-brand-blue hover:underline"
            >
              Change phone number
            </button>
          )}
        </div>
        {ENABLE_ADMIN_PREVIEW && (
  <button
    type="button"
    onClick={handlePreview}
    className="mt-4 w-full rounded-lg border border-brand-blue px-4 py-3 font-semibold text-brand-blue transition hover:bg-light-blue"
  >
    Preview Admin Portal
  </button>
)}

        <p className="mt-8 text-center text-xs text-ink-muted">
          Secure access for authorised administrators only.
        </p>
      </div>
    </main>
  );
}
