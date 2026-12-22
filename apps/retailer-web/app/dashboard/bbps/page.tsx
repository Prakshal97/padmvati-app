import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'BBPS',
};

export default function BbpsPage() {
  return <ServicePlaceholder href="/dashboard/bbps" />;
}
