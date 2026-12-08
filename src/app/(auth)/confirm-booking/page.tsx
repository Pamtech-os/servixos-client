import type { Metadata } from 'next';
import ConfirmBooking from '@/views/ConfirmBooking';

export const metadata: Metadata = {
  title: 'Confirm Booking',
  description: 'Confirm your email to complete your booking.',
  robots: { index: false, follow: false },
  // The URL carries a single-use token; never send it to other sites.
  referrer: 'no-referrer',
};

export default async function ConfirmBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  const value = (Array.isArray(token) ? token[0] : token)?.trim() ?? '';
  return <ConfirmBooking token={value} />;
}
