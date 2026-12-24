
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