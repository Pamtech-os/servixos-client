'use client';

import { useMemo, useState } from 'react';
import { CreditCard, Lock } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import ModernSpinner from '@/components/ModernSpinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatMinorAmount, fromMinorUnits, toMinorUnits } from '@/lib/money';
import type { InvoicePaymentLimits } from '@/lib/api/client-api';

type Choice = 'minimum' | 'full' | 'other';

interface PayAmountPanelProps {
  currency: string;
  /** Older API responses have no limits: only the full balance is offered. */
  payment?: InvoicePaymentLimits;
  balanceDue: number;
  redirecting: boolean;
  error: string;
  /** `amount` in minor units; undefined pays the whole balance. */
  onPay: (amount: number | undefined) => void;
  size?: 'default' | 'lg';
}

/**
 * Minimum, full balance, or another amount between the server's limits. The server checks the
 * amount again, so this only keeps the client from choosing one it would refuse.
 */
export default function PayAmountPanel({
  currency,
  payment,
  balanceDue,
  redirecting,
  error,
  onPay,
  size = 'default',
}: PayAmountPanelProps) {
  const { t, language } = useI18n();
  const money = (amount: number) => formatMinorAmount(amount, currency, language);
  const balance = payment?.balanceDue ?? balanceDue;
  const minimum = payment?.minimumPayment ?? null;
  const maxPartial = payment?.maximumPartialPayment ?? null;
  // Partial amounts exist only when the server allows one short of the full balance.
  const canChoose = minimum !== null && maxPartial !== null && minimum < balance;
  const [choice, setChoice] = useState<Choice>(() =>
    canChoose && payment && !payment.upfrontMet ? 'minimum' : 'full'
  );
  const [otherText, setOtherText] = useState('');

  const otherAmount = useMemo(() => {
    const value = Number(otherText.replace(',', '.'));
    return otherText.trim() && Number.isFinite(value) ? toMinorUnits(value, currency) : null;
  }, [otherText, currency]);

  const otherError: TranslationKey | null =
    choice !== 'other' || otherAmount === null || minimum === null || maxPartial === null
      ? null
      : otherAmount === balance
        ? null
        : otherAmount > balance
          ? 'payment.errorAboveBalance'
          : otherAmount < minimum
            ? 'payment.errorBelowMinimum'
            : otherAmount > maxPartial
              ? 'payment.errorLeavesTooLittle'
              : null;

  const amount: number | undefined =
    !canChoose || choice === 'full'
      ? undefined
      : choice === 'minimum'
        ? (minimum ?? undefined)
        : (otherAmount ?? undefined);
  const payable = amount === undefined ? balance : amount;
  const ready = choice !== 'other' || (otherAmount !== null && !otherError);

  const options: { key: Choice; label: string; detail?: string }[] = canChoose
    ? [
        {
          key: 'minimum',
          label:
            payment && !payment.upfrontMet && payment.minUpfrontPercent !== null
              ? t('payment.chooseUpfront', { percent: payment.minUpfrontPercent })
              : t('payment.chooseMinimum'),
          detail: money(minimum ?? 0),
        },
        { key: 'full', label: t('payment.chooseFull'), detail: money(balance) },
        {
          key: 'other',
          label: t('payment.chooseOther'),
          detail: t('payment.otherRange', { min: money(minimum ?? 0), max: money(maxPartial ?? 0) }),
        },
      ]
    : [];

  return (
    <div className='space-y-3'>
      {payment?.balanceDueAfterWork && (
        <p className='rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground'>
          {t('payment.restAfterWork')}
        </p>
      )}
      {payment && !payment.upfrontMet && payment.minUpfrontAmount !== null && (
        <p className='text-xs text-muted-foreground'>
          {t('payment.upfrontNote', { amount: money(payment.minUpfrontAmount) })}
        </p>
      )}

      {canChoose && (
        <div role='radiogroup' aria-label={t('payment.chooseAmount')} className='space-y-2'>
          {options.map((option) => (
            <button
              key={option.key}
              type='button'
              role='radio'
              aria-checked={choice === option.key}
              onClick={() => setChoice(option.key)}
              disabled={redirecting}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-start text-sm transition-colors',
                choice === option.key
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:bg-muted/50'
              )}
            >
              <span className='font-medium'>{option.label}</span>
              <span className='text-xs text-muted-foreground'>{option.detail}</span>
            </button>
          ))}
          {choice === 'other' && (
            <div className='space-y-1'>
              <Input
                inputMode='decimal'
                autoFocus
                value={otherText}
                onChange={(e) => setOtherText(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder={String(fromMinorUnits(minimum ?? 0, currency))}
                aria-label={t('payment.chooseOther')}
                aria-invalid={!!otherError}
                disabled={redirecting}
              />
              {otherError && <p className='text-xs text-destructive'>{t(otherError)}</p>}
            </div>
          )}
        </div>
      )}

      {error && <p className='text-center text-sm text-destructive'>{error}</p>}
      <Button
        className='w-full gap-2 gradient-bg text-primary-foreground'
        size={size}
        onClick={() => onPay(amount)}
        disabled={redirecting || !ready}
      >
        {redirecting ? (
          <>
            <ModernSpinner size='sm' color='primary-foreground' /> {t('payment.redirecting')}
          </>
        ) : (
          <>
            <CreditCard className='h-4 w-4' /> {t('payment.payAmount', { amount: money(payable) })}
          </>
        )}
      </Button>
      <p className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
        <Lock className='h-3 w-3' /> {t('payment.secure')}
      </p>
    </div>
  );
}
