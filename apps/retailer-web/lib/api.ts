export const BACKEND_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const USE_API_PROXY = process.env.NEXT_PUBLIC_USE_API_PROXY !== 'false';

/**
 * In the browser, requests default to `/api`, which Next.js rewrites to
 * `${NEXT_PUBLIC_API_URL}/:path*` (see next.config.ts). This prevents CORS errors
 * because the existing NestJS API does not call `app.enableCors()`.
 * Set NEXT_PUBLIC_USE_API_PROXY=false only if CORS is configured on the backend.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined' && USE_API_PROXY) {
    return '/api';
  }
  return BACKEND_BASE_URL;
}

export interface HealthResponse {
  status: 'ok';
}

export interface RequestOtpPayload {
  phone: string;
}

export interface RequestOtpResponse {
  message: string;
}

export interface VerifyOtpPayload {
  phone: string;
  code: string;
}

export interface VerifyOtpResponse {
  accessToken: string;
}

export type UserRole = 'ADMIN' | 'RETAILER';

export interface UserProfile {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface WalletBalanceResponse {
  balanceInPaise: string;
  balanceInRupees: string;
}

export type WalletTransactionType = 'RECHARGE' | 'BBPS' | 'DMT' | 'AEPS' | 'MOCK_CREDIT';

export type WalletTransactionStatus = 'INITIATED' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED';

export interface WalletTransactionItem {
  id: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amountInPaise: string;
  description: string | null;
  createdAt: string;
}

export interface WalletPagination {
  currentPage: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
}

export interface WalletTransactionsResponse {
  data: WalletTransactionItem[];
  pagination: WalletPagination;
}

export interface FetchWalletTransactionsParams {
  page: number;
  limit: number;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface ErrorBody {
  message?: unknown;
  error?: unknown;
}

function extractErrorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'object' && body !== null) {
    const { message, error } = body as ErrorBody;
    if (typeof message === 'string' && message.trim().length > 0) {
      return message;
    }
    if (Array.isArray(message)) {
      const parts = message.filter((item): item is string => typeof item === 'string');
      if (parts.length > 0) {
        return parts.join('. ');
      }
    }
    if (typeof error === 'string' && error.trim().length > 0) {
      return error;
    }
  }
  return fallback;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string;
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions,
  validate: (data: unknown) => data is T,
  invalidResponseMessage: string,
): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers = new Headers(options.headers);
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(
      'Unable to reach the backend service. Please verify the API server is running.',
      0,
    );
  }

  const data = await parseJsonSafe(response);

  if (!response.ok) {
    const isProxyUnreachable =
      data === null && (response.status === 500 || response.status === 502 || response.status === 503 || response.status === 504);
    const fallback = isProxyUnreachable
      ? 'Unable to reach the backend service. Please verify the API server is running.'
      : `Request failed with status ${response.status}.`;
    throw new ApiError(extractErrorMessage(data, fallback), response.status);
  }

  if (!validate(data)) {
    throw new ApiError(invalidResponseMessage, response.status);
  }

  return data;
}

function isHealthResponse(data: unknown): data is HealthResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'status' in data &&
    (data as { status: unknown }).status === 'ok'
  );
}

function isRequestOtpResponse(data: unknown): data is RequestOtpResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'message' in data &&
    typeof (data as { message: unknown }).message === 'string'
  );
}

function isVerifyOtpResponse(data: unknown): data is VerifyOtpResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'accessToken' in data &&
    typeof (data as { accessToken: unknown }).accessToken === 'string' &&
    (data as { accessToken: string }).accessToken.trim().length > 0
  );
}

function isUserProfile(data: unknown): data is UserProfile {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.phone === 'string' &&
    typeof candidate.name === 'string' &&
    (candidate.role === 'ADMIN' || candidate.role === 'RETAILER') &&
    typeof candidate.createdAt === 'string'
  );
}

const VALID_TRANSACTION_TYPES = new Set<WalletTransactionType>([
  'RECHARGE',
  'BBPS',
  'DMT',
  'AEPS',
  'MOCK_CREDIT',
]);

const VALID_TRANSACTION_STATUSES = new Set<WalletTransactionStatus>([
  'INITIATED',
  'PENDING',
  'SUCCESS',
  'FAILED',
  'REVERSED',
]);

function isWalletBalanceResponse(data: unknown): data is WalletBalanceResponse {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.balanceInPaise === 'string' &&
    /^-?\d+$/.test(candidate.balanceInPaise) &&
    typeof candidate.balanceInRupees === 'string'
  );
}

function isWalletTransactionItem(data: unknown): data is WalletTransactionItem {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.type === 'string' &&
    VALID_TRANSACTION_TYPES.has(candidate.type as WalletTransactionType) &&
    typeof candidate.status === 'string' &&
    VALID_TRANSACTION_STATUSES.has(candidate.status as WalletTransactionStatus) &&
    typeof candidate.amountInPaise === 'string' &&
    /^-?\d+$/.test(candidate.amountInPaise) &&
    (candidate.description === null || typeof candidate.description === 'string') &&
    typeof candidate.createdAt === 'string'
  );
}

function isWalletTransactionsResponse(data: unknown): data is WalletTransactionsResponse {
  if (typeof data !== 'object' || data === null) {
    return false;
  }
  const candidate = data as Record<string, unknown>;
  if (!Array.isArray(candidate.data) || !candidate.data.every(isWalletTransactionItem)) {
    return false;
  }
  if (typeof candidate.pagination !== 'object' || candidate.pagination === null) {
    return false;
  }
  const pagination = candidate.pagination as Record<string, unknown>;
  return (
    typeof pagination.currentPage === 'number' &&
    Number.isInteger(pagination.currentPage) &&
    typeof pagination.pageSize === 'number' &&
    Number.isInteger(pagination.pageSize) &&
    typeof pagination.totalRecords === 'number' &&
    Number.isInteger(pagination.totalRecords) &&
    typeof pagination.totalPages === 'number' &&
    Number.isInteger(pagination.totalPages)
  );
}

export async function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>(
    '/health',
    { method: 'GET', signal },
    isHealthResponse,
    'Backend returned an unexpected health check response.',
  );
}

export async function requestOtp(
  payload: RequestOtpPayload,
  signal?: AbortSignal,
): Promise<RequestOtpResponse> {
  return apiRequest<RequestOtpResponse>(
    '/auth/request-otp',
    { method: 'POST', body: payload, signal },
    isRequestOtpResponse,
    'Unexpected response received while requesting OTP.',
  );
}

export async function verifyOtp(
  payload: VerifyOtpPayload,
  signal?: AbortSignal,
): Promise<VerifyOtpResponse> {
  return apiRequest<VerifyOtpResponse>(
    '/auth/verify-otp',
    { method: 'POST', body: payload, signal },
    isVerifyOtpResponse,
    'Unexpected response received while verifying OTP.',
  );
}

export function getAuthHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchCurrentUser(
  token: string,
  signal?: AbortSignal,
): Promise<UserProfile> {
  return apiRequest<UserProfile>(
    '/users/me',
    { method: 'GET', token, signal },
    isUserProfile,
    'Unexpected response received while loading user profile.',
  );
}

export async function fetchWalletBalance(
  token: string,
  signal?: AbortSignal,
): Promise<WalletBalanceResponse> {
  return apiRequest<WalletBalanceResponse>(
    '/wallet/me/balance',
    { method: 'GET', token, signal },
    isWalletBalanceResponse,
    'Unexpected response received while loading wallet balance.',
  );
}

export async function fetchWalletTransactions(
  token: string,
  params: FetchWalletTransactionsParams,
  signal?: AbortSignal,
): Promise<WalletTransactionsResponse> {
  const searchParams = new URLSearchParams({
    page: String(params.page),
    limit: String(params.limit),
  });

  return apiRequest<WalletTransactionsResponse>(
    `/wallet/me/transactions?${searchParams.toString()}`,
    { method: 'GET', token, signal },
    isWalletTransactionsResponse,
    'Unexpected response received while loading wallet transactions.',
  );
}
