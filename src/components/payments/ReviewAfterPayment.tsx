'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';

interface ReviewAfterPaymentProps {
  review: { jobId: string; businessId: string };
}

/** Shown after a payment that settled a finished job: takes the client to its review form. */
const ReviewAfterPayment = ({ review }: ReviewAfterPaymentProps) => {
  const t = useT();
  const href = `/jobs?review=${encodeURIComponent(review.jobId)}&business=${encodeURIComponent(review.businessId)}`;

  return (
    <div className='flex flex-col items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center'>
      <Star className='h-6 w-6 fill-amber-400 text-amber-500' />
      <div>
        <p className='text-sm font-semibold'>{t('reviewPrompt.paidTitle')}</p>
        <p className='text-sm text-muted-foreground'>{t('reviewPrompt.paidBody')}</p>
      </div>
      <Button size='sm' className='gap-1.5' asChild>
        <Link href={href}>
          <Star size={14} /> {t('reviewPrompt.cta')}
        </Link>
      </Button>
    </div>
  );
};

export default ReviewAfterPayment;
