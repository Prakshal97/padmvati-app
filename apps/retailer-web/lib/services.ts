import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  BarChart3,
  Fingerprint,
  History,
  LayoutDashboard,
  ReceiptText,
  Smartphone,
  Wallet,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  shortTitle?: string;
}

export const DASHBOARD_NAV_ITEM: NavItem = {
  label: 'Dashboard',
  href: '/dashboard',
  icon: LayoutDashboard,
  description: 'Portal overview, backend connectivity, and quick navigation to retailer services.',
};

export const SERVICE_ITEMS: NavItem[] = [
  {
    label: 'Wallet',
    href: '/dashboard/wallet',
    icon: Wallet,
    description: 'Manage your retailer wallet balance, top-up requests, and settlement preferences.',
  },
  {
    label: 'Recharge',
    href: '/dashboard/recharge',
    icon: Smartphone,
    description: 'Process prepaid mobile, postpaid, and DTH recharges across supported operators.',
  },
  {
    label: 'DMT',
    href: '/dashboard/dmt',
    icon: ArrowLeftRight,
    shortTitle: 'Domestic Money Transfer',
    description: 'Initiate domestic money transfers with beneficiary management and IMPS/NEFT support.',
  },
  {
    label: 'BBPS',
    href: '/dashboard/bbps',
    icon: ReceiptText,
    shortTitle: 'Bharat Bill Payment System',
    description: 'Collect utility and recurring bill payments including electricity, gas, water, and broadband.',
  },
  {
    label: 'AEPS',
    href: '/dashboard/aeps',
    icon: Fingerprint,
    shortTitle: 'Aadhaar Enabled Payment System',
    description: 'Offer Aadhaar-authenticated cash withdrawal, balance enquiry, and mini statements.',
  },
  {
    label: 'Reports',
    href: '/dashboard/reports',
    icon: BarChart3,
    description: 'Review operational summaries, commission statements, and downloadable settlement reports.',
  },
  {
    label: 'Transaction History',
    href: '/dashboard/transactions',
    icon: History,
    description: 'Browse, filter, and reconcile all completed, pending, and failed service transactions.',
  },
];

export const ALL_NAV_ITEMS: NavItem[] = [DASHBOARD_NAV_ITEM, ...SERVICE_ITEMS];

export function getNavItemByPathname(pathname: string): NavItem {
  const exact = ALL_NAV_ITEMS.find((item) => item.href === pathname);
  if (exact) {
    return exact;
  }

  const matchedService = SERVICE_ITEMS.find((item) => pathname.startsWith(`${item.href}/`));
  return matchedService ?? DASHBOARD_NAV_ITEM;
}
