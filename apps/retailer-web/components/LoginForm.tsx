'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Info,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { ApiError, fetchCurrentUser, requestOtp, verifyOtp } from '@/lib/api';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/lib/auth';
import { BrandMark } from './BrandMark';

type LoginStep = 'phone' | 'otp';

const PHONE_PATTERN = /^\d{10}$/;

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<LoginStep>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) {
      setCheckingSession(false);
      return;
    }

    const controller = new AbortController();
    fetchCurrentUser(token, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) {
          router.replace('/dashboard');
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          return;
        }
        if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
          clearAccessToken();
        }
        setCheckingSession(false);
      });

    return () => controller.abort();
  }, [router]);

  function handlePhoneChange(value: string) {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 10);
    setPhone(digitsOnly);
    if (errorMessage) {
      setErrorMessage(null);
    }
  }

  function handleOtpChange(value: string) {
    const sanitized = value.replace(/\s/g, '').slice(0, 6);
    setOtp(sanitized);
    if (errorMessage) {
      setErrorMessage(null);
    }
  }

  async function handleRequestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isResending) {
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);

    if (!PHONE_PATTERN.test(phone)) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await requestOtp({ phone });
      setStep('otp');
      setOtp('');
      setStatusMessage(
        `${response.message}. Enter the 6-digit OTP to continue (expires in 5 minutes). In local development, check the API server logs for the code.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to request OTP right now. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (isSubmitting || isResending) {
      return;
    }

    if (!PHONE_PATTERN.test(phone)) {
      setStep('phone');
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setIsResending(true);
    try {
      const response = await requestOtp({ phone });
      setOtp('');
      setStatusMessage(
        `${response.message}. A new 6-digit OTP has been generated (expires in 5 minutes). In local development, check the API server logs for the code.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to re-request OTP right now. Please try again.',
      );
    } finally {
      setIsResending(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isResending) {
      return;
    }

    setErrorMessage(null);

    const trimmedOtp = otp.trim();
    if (!trimmedOtp) {
      setErrorMessage('Please enter the OTP code to continue.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await verifyOtp({ phone, code: trimmedOtp });
      setAccessToken(response.accessToken);
      router.replace('/dashboard');
    } catch (error) {
      const fallback = 'Unable to verify OTP right now. Please try again.';
      const message =
        error instanceof ApiError
          ? error.status === 400 && error.message === 'Invalid phone number or OTP'
            ? 'Invalid or expired OTP. Please double-check the code or request a new OTP.'
            : error.message
          : fallback;
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleChangePhone() {
    setStep('phone');
    setOtp('');
    setErrorMessage(null);
    setStatusMessage(null);
  }

  if (checkingSession) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-slate-600">
        <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-700" aria-hidden="true" />
        <p className="text-sm font-medium">Checking session...</p>
      </main>
    );
  }

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-12">
      <aside className="hidden flex-col justify-between bg-slate-900 p-10 text-slate-300 lg:col-span-5 lg:flex xl:p-12">
        <div className="flex items-center gap-3">
          <BrandMark className="h-9 w-9" />
          <div>
            <p className="text-base font-semibold tracking-tight text-white">Padmavati</p>
            <p className="text-xs font-medium text-slate-400">Retailer Portal</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Unified workspace for retail fintech operations
          </h1>
          <p className="text-sm leading-relaxed text-slate-400">
            Sign in with your registered mobile number to access the Padmavati Retailer Portal
            shell, monitor backend connectivity, and navigate upcoming service modules.
          </p>

          <ul className="space-y-3 border-t border-slate-800 pt-6 text-sm text-slate-300">
            <li className="flex items-center gap-3">
              <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-blue-400" aria-hidden="true" />
              <span>OTP-based authentication backed by JWT sessions</span>
            </li>
            <li className="flex items-center gap-3">
              <Smartphone className="h-4.5 w-4.5 shrink-0 text-blue-400" aria-hidden="true" />
              <span>Prepared routes for Recharge, DMT, BBPS, and AEPS</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-slate-500">
          Padmavati Retailer Portal &middot; Authorized access only
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <BrandMark className="h-9 w-9" />
            <div>
              <p className="text-base font-semibold tracking-tight text-slate-900">Padmavati</p>
              <p className="text-xs font-medium text-slate-500">Retailer Portal</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.06)] sm:p-8">
            <div className="mb-6 space-y-1.5">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                {step === 'phone' ? 'Sign in to your account' : 'Enter verification OTP'}
              </h2>
              <p className="text-sm text-slate-600">
                {step === 'phone'
                  ? 'Enter your registered 10-digit mobile number to request an OTP.'
                  : `Verify the OTP code for +91 ${phone} to access the dashboard.`}
              </p>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {statusMessage && step === 'otp' ? (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs leading-relaxed text-blue-800"
              >
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            ) : null}

            {step === 'phone' ? (
              <form onSubmit={(event) => void handleRequestOtp(event)} noValidate className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="mobile-number"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Mobile number
                  </label>
                  <div className="flex rounded-lg border border-slate-300 bg-white shadow-2xs transition-colors focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
                    <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-600 rounded-l-lg">
                      +91
                    </span>
                    <input
                      id="mobile-number"
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={phone}
                      onChange={(event) => handlePhoneChange(event.target.value)}
                      disabled={isSubmitting}
                      aria-invalid={errorMessage ? true : undefined}
                      className="h-11 w-full rounded-r-lg bg-transparent px-3.5 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50"
                      required
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    Enter exactly 10 digits without spaces or country code.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Requesting OTP...
                    </>
                  ) : (
                    <>
                      Get OTP
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={(event) => void handleVerifyOtp(event)} noValidate className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="otp-code"
                      className="block text-sm font-medium text-slate-700"
                    >
                      One-Time Password (OTP)
                    </label>
                    <button
                      type="button"
                      onClick={handleChangePhone}
                      disabled={isSubmitting || isResending}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 transition-colors hover:text-blue-800 disabled:opacity-60"
                    >
                      <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                      Change number
                    </button>
                  </div>

                  <input
                    id="otp-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Enter OTP code"
                    value={otp}
                    onChange={(event) => handleOtpChange(event.target.value)}
                    disabled={isSubmitting}
                    aria-invalid={errorMessage ? true : undefined}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm tracking-widest tabular-nums text-slate-900 shadow-2xs transition-colors placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Verifying OTP...
                    </>
                  ) : (
                    'Verify OTP'
                  )}
                </button>

                <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
                  <span>Need to request the OTP again?</span>
                  <button
                    type="button"
                    onClick={() => void handleResendOtp()}
                    disabled={isSubmitting || isResending}
                    className="font-semibold text-blue-700 transition-colors hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isResending ? 'Requesting...' : 'Request again'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            Session authentication is validated against the Padmavati backend API.
          </p>
        </div>
      </main>
    </div>
  );
}
