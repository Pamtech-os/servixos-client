import type { Metadata } from 'next';
import PortalProfile from '@/views/PortalProfile';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Manage your personal details and password.',
};

export default function ProfilePage() {
  return <PortalProfile />;
}
