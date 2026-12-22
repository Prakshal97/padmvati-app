import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'AEPS',
};

export default function AepsPage() {
  return <ServicePlaceholder href="/dashboard/aeps" />;
}
