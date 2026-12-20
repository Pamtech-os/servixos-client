'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, CreditCard, Lock } from 'lucide-react';
import type { TranslationKey } from '@/i18n/translate';
import { useI18n } from '@/i18n/I18nProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import ModernSpinner from '@/components/ModernSpinner';
import InvoiceAmounts from '@/components/payments/InvoiceAmounts';
import { ApiError } from '@/lib/api/client-api';
import { confirmPortalInvoicePayment, startPortalInvoicePayment } from '@/lib/api/portal-api';
import { usePortalInvoiceQuery } from '@/lib/server-state/hooks';
import { queryKeys } from '@/lib/server-state/query-keys';
import { usePaymentReturn } from '@/hooks/usePaymentReturn';
import { formatMinorAmount } from '@/lib/money';

const statusStyles: Record<string, string> = {
  paid: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  partial: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  unpaid: 'bg-destructive/10 text-destructive border-destructive/20',
};

const statusLabel: Record<string, TranslationKey> = {
  paid: 'invoices.paid',
  partial: 'invoices.partial',
  unpaid: 'invoices.unpaid',
};

interface PortalInvoiceDetailProps {
  invoiceId: string;
  /** Stripe sent the client back with ?payment=success. */
  justPaid: boolean;
  /** The Checkout session Stripe returned with (?session_id=), used to confirm the payment. */
  sessionId?: string;
}

const PortalInvoiceDetail = ({ invoiceId, justPaid, sessionId }: PortalInvoiceDetailProps) => {
  const { t, language } = useI18n();
  const queryClient = useQueryClient();
  const { data: invoice, error, isPending, refetch } = usePortalInvoiceQuery(invoiceId);
  const [redirecting, setRedirecting] = useState(false);
  const [payError, setPayError] = useState('');

  const confirmPayment = useCallback(
    (id: string) => confirmPortalInvoicePayment(invoiceId, id),
    [invoiceId]
  );
  // Totals elsewhere in the portal change with the payment too.
  const refreshAfterPayment = useCallback(() => {
    void refetch();
    void queryClient.invalidateQueries({ queryKey: queryKeys.invoices, exact: false });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  }, [refetch, queryClient]);
  usePaymentReturn(justPaid, 'payment', sessionId, confirmPayment, refreshAfterPayment);

  const handlePay = async () => {
    setPayError('');
    setRedirecting(true);
    try {
      window.location.assign(await startPortalInvoicePayment(invoiceId));
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : t('payment.failed'));
      setRedirecting(false);
    }
  };

  const backLink = (
    <Button asChild variant='ghost' size='sm' className='-ms-2 gap-1.5'>
      <Link href='/invoices'>
        <ArrowLeft className='h-4 w-4 rtl:rotate-180' /> {t('payment.backToInvoices')}
      </Link>
    </Button>
  );

  if (isPending) {
    return (
      <div className='flex justify-center py-16'>
        <ModernSpinner size='md' color='primary' />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className='space-y-4'>
        {backLink}
        <Card>
          <CardContent className='flex flex-col items-center gap-3 py-10 text-center'>
            <p className='text-sm text-muted-foreground'>
              {error instanceof ApiError ? error.message : t('payment.failed')}
            </p>
            {!(error instanceof ApiError && error.statusCode === 404) && (
              <Button variant='outline' size='sm' onClick={() => void refetch()}>
                {t('payment.tryAgain')}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const money = (amount: number) => formatMinorAmount(amount, invoice.currency, language);

  return (
    <div className='space-y-6'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className='space-y-2'
      >
        {backLink}
        <div className='flex flex-wrap items-center gap-3'>
          <h1 className='text-2xl font-bold'>
            {t('payment.invoiceNumber', { number: invoice.invoiceNumber })}
          </h1>
          <Badge variant='outline' className={statusStyles[invoice.status]}>
            {statusLabel[invoice.status] ? t(statusLabel[invoice.status]) : invoice.status}
          </Badge>
        </div>
        <p className='text-muted-foreground'>{invoice.serviceProvider.businessName}</p>
      </motion.div>

      {justPaid && (
        <p className='flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-600 dark:text-emerald-400'>
          <CheckCircle2 className='h-4 w-4 shrink-0' /> {t('payment.thankYou')}
        </p>
      )}

      <div className='grid gap-6 lg:grid-cols-3'>
        <Card className='lg:col-span-2'>
          <CardContent className='p-0'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('payment.description')}</TableHead>
                  <TableHead className='text-end'>{t('payment.quantity')}</TableHead>
                  <TableHead className='text-end'>{t('payment.unitPrice')}</TableHead>
                  <TableHead className='text-end'>{t('payment.lineTotal')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.lineItems.map((line, i) => (
                  <TableRow key={i}>
                    <TableCell>{line.description}</TableCell>
                    <TableCell className='text-end'>{line.quantity}</TableCell>
                    <TableCell className='text-end'>{money(line.unitPrice)}</TableCell>
                    <TableCell className='text-end font-medium'>{money(line.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className='text-base'>{t('payment.summary')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <InvoiceAmounts
              currency={invoice.currency}
              total={invoice.amount}
              paid={invoice.amountPaid}
              balance={invoice.balanceDue}
              dueDate={invoice.dueDate}
              status={invoice.status}
            />
            {/* Hidden right after paying: the webhook may not have updated the balance yet. */}
            {invoice.canPayOnline && !justPaid && (
              <div className='space-y-2'>
                {payError && <p className='text-sm text-destructive'>{payError}</p>}
                <Button
                  className='w-full gradient-bg gap-2 text-primary-foreground'
                  onClick={() => void handlePay()}
                  disabled={redirecting}
                >
                  {redirecting ? (
                    <>
                      <ModernSpinner size='sm' color='primary-foreground' /> {t('payment.redirecting')}
                    </>
                  ) : (
                    <>
                      <CreditCard className='h-4 w-4' /> {t('payment.payNow')}
                    </>
                  )}
                </Button>
                <p className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
                  <Lock className='h-3 w-3' /> {t('payment.secure')}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default PortalInvoiceDetail;
