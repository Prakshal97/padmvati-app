import type {
  AdminUser,
  KycStatus,
  RetailerProfile,
  RetailerWithUser,
  CommissionRule,
  CommissionType,
  CommissionRuleValue,
  ServiceType,
  ReportingOverview,
  ReportingTransactionsResponse,
} from '@/types';
import { API_BASE_URL } from './config';

async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    cache: 'no-store',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }

  return data as T;
}

export async function requestOtp(phone: string): Promise<{ message: string }> {
  return apiRequest('/auth/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
}

export async function verifyOtp(
  phone: string,
  code: string
): Promise<{ accessToken: string }> {
  return apiRequest('/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone, code }),
  });
}

export async function getCurrentUser(accessToken: string) {
  return apiRequest<{
    id: string;
    phone: string;
    name: string;
    role: 'ADMIN' | 'RETAILER';
    createdAt?: string;
  }>('/users/me', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function checkBackendHealth(): Promise<boolean> {
  try {
    const result = await apiRequest<{ status: string }>('/health');
    return result.status === 'ok';
  } catch {
    return false;
  }
}

export async function getUsers(
  accessToken: string
): Promise<AdminUser[]> {
  return apiRequest<AdminUser[]>('/users', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function updateUserStatus(
  id: string,
  isActive: boolean,
  accessToken: string
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/users/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ isActive }),
  });
}

export async function getRetailers(
  accessToken: string,
  kycStatus?: KycStatus
): Promise<RetailerWithUser[]> {
  const query = kycStatus
    ? `?kycStatus=${kycStatus}`
    : '';

  return apiRequest<RetailerWithUser[]>(`/retailers${query}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function updateRetailerKyc(
  id: string,
  kycStatus: Exclude<KycStatus, 'PENDING'>,
  accessToken: string
): Promise<RetailerProfile> {
  return apiRequest<RetailerProfile>(`/retailers/${id}/kyc`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ kycStatus }),
  });
}


export async function getCommissionRules(
  accessToken: string,
  serviceType?: ServiceType
): Promise<CommissionRule[]> {
  const query = serviceType ? `?serviceType=${serviceType}` : '';

  return apiRequest<CommissionRule[]>(`/commission/rules${query}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function createCommissionRule(
  data: {
    serviceType: ServiceType;
    type: CommissionType;
    value: CommissionRuleValue;
    isActive?: boolean;
  },
  accessToken: string
): Promise<CommissionRule> {
  return apiRequest<CommissionRule>('/commission/rules', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(data),
  });
}

export async function updateCommissionRule(
  id: string,
  data: {
    type?: CommissionType;
    value?: CommissionRuleValue;
    isActive?: boolean;
  },
  accessToken: string
): Promise<CommissionRule> {
  return apiRequest<CommissionRule>(`/commission/rules/${id}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(data),
  });
}

export async function getReportingOverview(
  accessToken: string
): Promise<ReportingOverview> {
  return apiRequest<ReportingOverview>('/reporting/overview', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function getReportingTransactions(
  accessToken: string,
  filters: {
    page?: number;
    limit?: number;
    from?: string;
    to?: string;
    serviceType?: ServiceType;
  } = {}
): Promise<ReportingTransactionsResponse> {
  const params = new URLSearchParams();

  if (filters.page !== undefined) params.set('page', String(filters.page));
  if (filters.limit !== undefined) params.set('limit', String(filters.limit));
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.serviceType) params.set('serviceType', filters.serviceType);

  const query = params.toString();

  return apiRequest<ReportingTransactionsResponse>(
    `/reporting/transactions${query ? `?${query}` : ''}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
}
