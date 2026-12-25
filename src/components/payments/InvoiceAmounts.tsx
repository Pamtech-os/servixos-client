'use client';

import { CheckCircle2 } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { formatMinorAmount } from '@/lib/money';
import type { InvoiceCharges } from '@/lib/api/client-api';

interface InvoiceAmountsProps {
  currency: string;
  /** Minor units. */
  total: number;
  paid: number;
  balance: number;
  dueDate?: string | null;
  status: 'paid' | 'partial' | 'unpaid';
  /** The price lines (subtotal, discount, delivery, taxes); older invoices have one tax rate. */
  charges?: InvoiceCharges;
}

/** Total, already paid and amount due, or "Paid in full" once nothing is owed. */
const InvoiceAmounts = ({
  currency,
  total,
  paid,
  balance,
  dueDate,
  status,
  charges,
}: InvoiceAmountsProps) => {
  const { t, language } = useI18n();
  const money = (amount: number) => formatMinorAmount(amount, currency, language);
  const due = dueDate ? new Date(dueDate) : null;

  return (
    <dl className='space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-sm'>
      {charges && <ChargeLines charges={charges} money={money} />}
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

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className='flex justify-between gap-4'>
    <dt className='text-muted-foreground'>{label}</dt>
    <dd>{value}</dd>
  </div>
);

/** Subtotal, discount, delivery and each tax, above the total. */
const ChargeLines = ({
  charges,
  money,
}: {
  charges: InvoiceCharges;
  money: (amount: number) => string;
}) => {
  const { t } = useI18n();
  if (charges.subtotal === null) {
    return charges.legacyTaxRate ? (
      <Row label={t('payment.taxRate')} value={`${charges.legacyTaxRate}%`} />
    ) : null;
  }
  const hasExtras = !!charges.discount || charges.deliveryFee > 0 || charges.taxes.length > 0;
  if (!hasExtras) return null;
  return (
    <div className='space-y-2 border-b border-border pb-2'>
      <Row label={t('payment.subtotal')} value={money(charges.subtotal)} />
      {charges.discount && (
        <Row
          label={
            charges.discount.type === 'percent'
              ? t('payment.discountPercent', { percent: charges.discount.value })
              : t('payment.discount')
          }
          value={`−${money(charges.discount.amount)}`}
        />
      )}
      {charges.deliveryFee > 0 && (
        <Row label={t('payment.deliveryFee')} value={money(charges.deliveryFee)} />
      )}
      {charges.taxes.map((tax, i) => (
        <Row
          key={`${tax.code}-${i}`}
          label={tax.type === 'percent' ? `${tax.name} (${tax.value}%)` : tax.name}
          value={money(tax.amount)}
        />
      ))}
    </div>
  );
};

export default InvoiceAmounts;
