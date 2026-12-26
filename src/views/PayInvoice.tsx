'use client';

import { useCallback, useState } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert } from 'lucide-react';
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
import InvoiceAmounts from '@/components/payments/InvoiceAmounts';
import PayAmountPanel from '@/components/payments/PayAmountPanel';
import ReviewAfterPayment from '@/components/payments/ReviewAfterPayment';
import type { CheckoutConfirmation } from '@/lib/api/client-api';
import { useProcessingWhile } from '@/lib/processing/store';

interface PayInvoiceProps {
  token: string;
  /** Stripe sent the client back with ?status=paid. */
  justPaid: boolean;
  /** The Checkout session Stripe returned with (?session_id=), used to confirm the payment. */
  sessionId?: string;
}

const PayInvoice = ({ token, justPaid, sessionId }: PayInvoiceProps) => {
  const { t } = useI18n();
  const [redirecting, setRedirecting] = useState(false);
  // `redirecting` stays true once Stripe's URL is assigned, so the modal covers the page change.
  useProcessingWhile('redirecting', redirecting);
  const [payError, setPayError] = useState('');
  const [review, setReview] = useState<CheckoutConfirmation['review']>(null);

  const { data: invoice, error, isPending, refetch } = useQuery({
    queryKey: ['pay', token],
    queryFn: () => getPayableInvoice(token),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const confirmPayment = useCallback(
    async (id: string) => {
      const result = await confirmPayLinkPayment(token, id);
      setReview(result.review ?? null);
      return result;
    },
    [token]
  );
  usePaymentReturn(justPaid, 'status', sessionId, confirmPayment, refetch);

  const handlePay = async (amount: number | undefined) => {
    setPayError('');
    setRedirecting(true);
    try {
      window.location.assign(await startPayLinkCheckout(token, amount));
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

              {review && <ReviewAfterPayment review={review} />}

              <InvoiceAmounts
                currency={invoice.currency}
                total={invoice.totalAmount}
                paid={invoice.amountPaid}
                balance={invoice.balanceDue}
                dueDate={invoice.dueDate}
                status={invoice.status}
                charges={invoice.charges}
              />

              {invoice.canPayOnline && !justPaid && (
                <PayAmountPanel
                  currency={invoice.currency}
                  payment={invoice.payment}
                  balanceDue={invoice.balanceDue}
                  redirecting={redirecting}
                  error={payError}
                  onPay={(amount) => void handlePay(amount)}
                  size='lg'
                />
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default PayInvoice;
