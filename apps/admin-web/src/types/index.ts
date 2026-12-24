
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
