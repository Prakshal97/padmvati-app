import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'Transaction History',
};

export default function TransactionsPage() {
  return <ServicePlaceholder href="/dashboard/transactions" />;
}
