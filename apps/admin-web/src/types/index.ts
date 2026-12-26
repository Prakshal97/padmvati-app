
export type UserRole = 'ADMIN' | 'RETAILER';

export interface User {
  id: string;
  phone: string;
  name: string;
  role: UserRole;
  createdAt?: string;
}
export interface AdminUser extends User {
  createdAt: string;
  isActive: boolean;
}

export interface AuthSession {
  accessToken: string;
  user: User;
}

export interface ApiError {
  message: string;
}

export type ConnectionStatus =
  | 'checking'
  | 'connected'
  | 'disconnected';

export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface RetailerProfile {
  id: string;
  userId: string;
  shopName: string;
  address: string;
  kycStatus: KycStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RetailerWithUser extends RetailerProfile {
  user: {
    name: string;
    phone: string;
  };
}

export type CommissionType = 'PERCENTAGE' | 'FIXED' | 'SLAB';

export type ServiceType = 'RECHARGE' | 'BBPS' | 'DMT' | 'AEPS';

export interface FixedSlab {
  fromPaise: number;
  toPaise: number | null;
  kind: 'FIXED';
  amountPaise: number;
}

export interface PercentageSlab {
  fromPaise: number;
  toPaise: number | null;
  kind: 'PERCENTAGE';
  percent: number;
}

export type CommissionSlab = FixedSlab | PercentageSlab;

export type CommissionRuleValue =
  | { percent: number }
  | { amountPaise: number }
  | { slabs: CommissionSlab[] };

export interface CommissionRule {
  id: string;
  serviceType: ServiceType;
  type: CommissionType;
  value: CommissionRuleValue;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportingOverview {
  date: string;
  timezone: string;
  totalRetailers: number;
  totalVerifiedRetailers: number;
  transactions: {
    totalCount: number;
    successfulCount: number;
  };
  totalTransactionVolumeInPaise: string;
  totalCommissionPaidInPaise: string;
  commissionBasis: 'RECOMPUTED_FROM_ACTIVE_RULES';
}

export interface ReportingTransaction {
  id: string;
  type: ServiceType;
  status: string;
  amountInPaise: string;
  description: string | null;
  createdAt: string;
  retailer: {
    userId: string;
    name: string;
    phone: string;
    shopName: string | null;
  };
}

export interface ReportingTransactionsResponse {
  items: ReportingTransaction[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
