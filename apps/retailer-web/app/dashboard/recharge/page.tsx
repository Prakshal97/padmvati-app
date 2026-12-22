import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'Recharge',
};

export default function RechargePage() {
  return <ServicePlaceholder href="/dashboard/recharge" />;
}
