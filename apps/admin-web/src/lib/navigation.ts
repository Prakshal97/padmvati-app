
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Percent,
  ArrowLeftRight,
  FileText,
  BarChart3,
} from 'lucide-react';

import type { LucideIcon } from 'lucide-react';

export interface NavItemConfig {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

export const navigationItems: NavItemConfig[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
    description: 'Overview of your admin portal',
  },
  {
    label: 'User Management',
    href: '/dashboard/users',
    icon: Users,
    description: 'Manage registered users',
  },
  {
    label: 'KYC Management',
    href: '/dashboard/kyc',
    icon: ShieldCheck,
    description: 'Review KYC verification records',
  },
  {
    label: 'Commission Management',
    href: '/dashboard/commissions',
    icon: Percent,
    description: 'Manage commission records',
  },
  {
    label: 'Transaction Monitoring',
    href: '/dashboard/transactions',
    icon: ArrowLeftRight,
    description: 'Monitor transaction activity',
  },
  {
    label: 'Reporting',
    href: '/dashboard/reports',
    icon: FileText,
    description: 'View reports',
  },
  {
    label: 'Analytics',
    href: '/dashboard/analytics',
    icon: BarChart3,
    description: 'View business analytics',
  },
];
