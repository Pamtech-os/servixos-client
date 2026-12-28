import type { Metadata } from 'next';
import PayInvoice from '@/views/PayInvoice';
import AppAvailabilityGate from '@/components/app-access/AppAvailabilityGate';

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
  searchParams: Promise<{ status?: string | string[]; session_id?: string | string[] }>;
}) {
  const [{ token }, { status, session_id }] = await Promise.all([params, searchParams]);
  return (
    <AppAvailabilityGate module='invoices'>
      <PayInvoice
        token={token}
        justPaid={status === 'paid'}
        sessionId={typeof session_id === 'string' ? session_id : undefined}
      />
    </AppAvailabilityGate>
  );
}
