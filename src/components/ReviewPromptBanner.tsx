'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';
import { usePortalPendingReviewsQuery } from '@/lib/server-state/hooks';
import { useAppAccess } from '@/hooks/useAppAccess';

interface ReviewPromptBannerProps {
  /** On the Jobs page the button opens the form in place instead of navigating. */
  onReview?: (jobId: string) => void;
}

/** "Leave a review" for each finished, fully paid job the client has not reviewed yet. */
const ReviewPromptBanner = ({ onReview }: ReviewPromptBannerProps) => {
  const t = useT();
  const { data: pending = [] } = usePortalPendingReviewsQuery();
  const { isModuleOn } = useAppAccess();
  if (pending.length === 0 || !isModuleOn('reviews')) return null;

  return (
    <div className='space-y-2'>
      {pending.map((item) => (
        <div
          key={item.jobId}
          className='flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between'
        >
          <div className='flex items-start gap-3'>
            <Star className='mt-0.5 h-5 w-5 shrink-0 fill-amber-400 text-amber-500' />
            <div>
              <p className='text-sm font-semibold'>{t('reviewPrompt.title')}</p>
              <p className='text-sm text-muted-foreground'>
                {t('reviewPrompt.body', { job: item.jobTitle ?? t('reviewPrompt.yourJob') })}
              </p>
            </div>
          </div>
          {onReview ? (
            <Button size='sm' className='shrink-0 gap-1.5' onClick={() => onReview(item.jobId)}>
              <Star size={14} /> {t('reviewPrompt.cta')}
            </Button>
          ) : (
            <Button size='sm' className='shrink-0 gap-1.5' asChild>
              <Link href={`/jobs?review=${encodeURIComponent(item.jobId)}`}>
                <Star size={14} /> {t('reviewPrompt.cta')}
              </Link>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
};

export default ReviewPromptBanner;
