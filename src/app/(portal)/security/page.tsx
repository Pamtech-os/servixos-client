import type { Metadata } from 'next';
import PortalSecurity from '@/views/PortalSecurity';

export const metadata: Metadata = {
  title: 'Security',
  description: 'Manage two-factor authentication for your client account.',
};

export default function SecurityPage() {
  return <PortalSecurity />;
}
