import type { Metadata } from 'next';
import PayInvoice from '@/views/PayInvoice';

export const metadata: Metadata = {
  title: 'Pay Invoice',
  description: 'Pay your invoice securely by card.',
  robots: { index: false, follow: false },
  // The URL carries the payment token; never send it to other sites.
  referrer: 'no-referrer',
};

export default async function PayInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const [{ token }, { status }] = await Promise.all([params, searchParams]);
  return <PayInvoice token={token} justPaid={status === 'paid'} />;
}
