'use client';

import { CheckCircle2 } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { formatMinorAmount } from '@/lib/money';

interface InvoiceAmountsProps {
  currency: string;
  /** Minor units. */
  total: number;
  paid: number;
  balance: number;
  dueDate?: string | null;
  status: 'paid' | 'partial' | 'unpaid';
}

/** Total, already paid and amount due, or "Paid in full" once nothing is owed. */
const InvoiceAmounts = ({ currency, total, paid, balance, dueDate, status }: InvoiceAmountsProps) => {
  const { t, language } = useI18n();
  const money = (amount: number) => formatMinorAmount(amount, currency, language);
  const due = dueDate ? new Date(dueDate) : null;

  return (
    <dl className='space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-sm'>
      <div className='flex justify-between gap-4'>
        <dt className='text-muted-foreground'>{t('payment.total')}</dt>
        <dd className='font-medium'>{money(total)}</dd>
      </div>
      {paid > 0 && (
        <div className='flex justify-between gap-4'>
          <dt className='text-muted-foreground'>{t('payment.alreadyPaid')}</dt>
          <dd className='font-medium'>{money(paid)}</dd>
        </div>
      )}
      {due && !Number.isNaN(due.getTime()) && status !== 'paid' && (
        <div className='flex justify-between gap-4'>
          <dt className='text-muted-foreground'>{t('payment.dueDate')}</dt>
          {/* Due dates are calendar days at UTC midnight. */}
          <dd className='font-medium'>
            {due.toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
          </dd>
        </div>
      )}
      <div className='flex items-center justify-between gap-4 border-t border-border pt-2'>
        {status === 'paid' || balance <= 0 ? (
          <>
            <dt className='sr-only'>{t('payment.amountDue')}</dt>
            <dd className='flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400'>
              <CheckCircle2 className='h-4 w-4' /> {t('payment.paidInFull')}
            </dd>
          </>
        ) : (
          <>
            <dt className='font-semibold'>{t('payment.amountDue')}</dt>
            <dd className='text-lg font-bold'>{money(balance)}</dd>
          </>
        )}
      </div>
    </dl>
  );
};

export default InvoiceAmounts;
