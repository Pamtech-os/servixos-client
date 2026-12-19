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
  searchParams: Promise<{ payment?: string | string[] }>;
}) {
  const [{ id }, { payment }] = await Promise.all([params, searchParams]);
  return <PortalInvoiceDetail invoiceId={id} justPaid={payment === 'success'} />;
}
