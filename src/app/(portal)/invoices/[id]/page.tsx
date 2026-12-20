import type { Metadata } from 'next';
import PortalInvoiceDetail from '@/views/PortalInvoiceDetail';

export const metadata: Metadata = {
  title: 'Invoice',
  description: 'Invoice details and online payment.',
};

export default async function InvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ payment?: string | string[]; session_id?: string | string[] }>;
}) {
  const [{ id }, { payment, session_id }] = await Promise.all([params, searchParams]);
  return (
    <PortalInvoiceDetail
      invoiceId={id}
      justPaid={payment === 'success'}
      sessionId={typeof session_id === 'string' ? session_id : undefined}
    />
  );
}
