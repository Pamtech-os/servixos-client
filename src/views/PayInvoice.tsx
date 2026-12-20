'use client';

import { useCallback, useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, Lock } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import ModernSpinner from '@/components/ModernSpinner';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import servixLogo from '@/assets/servix-logo.png';
import { ApiError } from '@/lib/api/client-api';
import {
  confirmPayLinkPayment,
  getPayableInvoice,
  startPayLinkCheckout,
} from '@/lib/api/portal-api';
import { usePaymentReturn } from '@/hooks/usePaymentReturn';
import { formatMinorAmount } from '@/lib/money';
import InvoiceAmounts from '@/components/payments/InvoiceAmounts';

interface PayInvoiceProps {
  token: string;
  /** Stripe sent the client back with ?status=paid. */
  justPaid: boolean;
  /** The Checkout session Stripe returned with (?session_id=), used to confirm the payment. */
  sessionId?: string;
}

const PayInvoice = ({ token, justPaid, sessionId }: PayInvoiceProps) => {
  const { t, language } = useI18n();
  const [redirecting, setRedirecting] = useState(false);
  const [payError, setPayError] = useState('');

  const { data: invoice, error, isPending, refetch } = useQuery({
    queryKey: ['pay', token],
    queryFn: () => getPayableInvoice(token),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const confirmPayment = useCallback(
    (id: string) => confirmPayLinkPayment(token, id),
    [token]
  );
  usePaymentReturn(justPaid, 'status', sessionId, confirmPayment, refetch);

  const handlePay = async () => {
    setPayError('');
    setRedirecting(true);
    try {
      window.location.assign(await startPayLinkCheckout(token));
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : t('payment.failed'));
      setRedirecting(false);
    }
  };

  const invalidMessage =
    error instanceof ApiError && error.statusCode === 404 ? error.message : null;

  return (
    <div className='relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10'>
      <ThemeToggle />

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6 }}
        className='relative z-10 w-full max-w-md'
      >
        <div className='rounded-2xl border border-border bg-card/80 p-8 shadow-lg backdrop-blur-xl'>
          <div className='mb-6 flex justify-center'>
            <Image src={servixLogo} alt='Servix OS' className='h-12 w-12' priority />
          </div>

          {isPending ? (
            <div className='flex justify-center py-8'>
              <ModernSpinner size='md' color='primary' />
            </div>
          ) : !invoice ? (
            <div className='flex flex-col items-center gap-4 text-center'>
              <CircleAlert className='h-9 w-9 text-amber-500' />
              <p className='text-sm text-muted-foreground'>
                {invalidMessage ?? (error instanceof ApiError ? error.message : t('payment.failed'))}
              </p>
              {!invalidMessage && (
                <Button variant='outline' onClick={() => void refetch()}>
                  {t('payment.tryAgain')}
                </Button>
              )}
            </div>
          ) : (
            <div className='space-y-6'>
              <div className='text-center'>
                <p className='text-sm text-muted-foreground'>{invoice.businessName}</p>
                <h1 className='font-display text-xl font-bold'>
                  {t('payment.invoiceNumber', { number: invoice.invoiceNumber })}
                </h1>
              </div>

              {justPaid && (
                <p className='flex items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-center text-sm font-medium text-emerald-600 dark:text-emerald-400'>
                  <CheckCircle2 className='h-4 w-4 shrink-0' /> {t('payment.thankYou')}
                </p>
              )}

              <InvoiceAmounts
                currency={invoice.currency}
                total={invoice.totalAmount}
                paid={invoice.amountPaid}
                balance={invoice.balanceDue}
                dueDate={invoice.dueDate}
                status={invoice.status}
              />

              {invoice.canPayOnline && !justPaid && (
                <div className='space-y-2'>
                  {payError && <p className='text-center text-sm text-destructive'>{payError}</p>}
                  <Button
                    className='w-full gradient-bg text-primary-foreground'
                    size='lg'
                    onClick={() => void handlePay()}
                    disabled={redirecting}
                  >
                    {redirecting ? (
                      <>
                        <ModernSpinner size='sm' color='primary-foreground' /> {t('payment.redirecting')}
                      </>
                    ) : (
                      t('payment.payAmount', {
                        amount: formatMinorAmount(invoice.balanceDue, invoice.currency, language),
                      })
                    )}
                  </Button>
                  <p className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
                    <Lock className='h-3 w-3' /> {t('payment.secure')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default PayInvoice;
