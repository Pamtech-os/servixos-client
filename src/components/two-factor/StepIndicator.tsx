'use client';

import { useT } from '@/i18n/I18nProvider';
import { Fragment } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StepIndicatorProps {
  steps: readonly string[];
  /** Zero-based index of the current step. */
  current: number;
}

const StepIndicator = ({ steps, current }: StepIndicatorProps) => {
  const t = useT();
  return (
  <div className='space-y-2'>
    <p className='text-xs font-medium text-muted-foreground'>
      {t('twoFactor.stepOf', { current: current + 1, total: steps.length })}
    </p>
    <ol className='flex items-start' aria-label={t('twoFactor.setupProgress')}>
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <Fragment key={label}>
            {index > 0 && (
              <li
                aria-hidden
                className={cn('mx-1.5 mt-3.5 h-px flex-1 transition-colors', done || active ? 'bg-primary' : 'bg-border')}
              />
            )}
            <li
              className='flex flex-col items-center gap-1'
              aria-current={active ? 'step' : undefined}
            >
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors',
                  done && 'border-primary bg-primary text-primary-foreground',
                  active && 'border-primary bg-primary/10 text-primary',
                  !done && !active && 'border-border text-muted-foreground'
                )}
              >
                {done ? <Check className='h-3.5 w-3.5' /> : index + 1}
              </span>
              <span
                className={cn(
                  'hidden whitespace-nowrap text-[11px] sm:block',
                  active ? 'font-medium text-foreground' : 'text-muted-foreground'
                )}
              >
                {label}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  </div>
  );
};

export default StepIndicator;
