import type { Metadata } from 'next';
import { ServicePlaceholder } from '@/components/ServicePlaceholder';

export const metadata: Metadata = {
  title: 'Reports',
};

export default function ReportsPage() {
  return <ServicePlaceholder href="/dashboard/reports" />;
}
