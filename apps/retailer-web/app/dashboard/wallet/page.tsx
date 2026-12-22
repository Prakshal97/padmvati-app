import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'Wallet',
};

export default function WalletPage() {
  return <ServicePlaceholder href="/dashboard/wallet" />;
}
