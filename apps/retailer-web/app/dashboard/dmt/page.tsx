import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'DMT',
};

export default function DmtPage() {
  return <ServicePlaceholder href="/dashboard/dmt" />;
}
