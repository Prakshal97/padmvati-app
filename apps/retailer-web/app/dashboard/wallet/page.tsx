import type { Metadata } from 'next';
import { WalletDashboard } from '@/components/WalletDashboard';

export const metadata: Metadata = {
  title: 'Wallet',
};

export default function WalletPage() {
  return <WalletDashboard />;
}
