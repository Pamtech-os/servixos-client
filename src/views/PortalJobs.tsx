'use client';

import type { TranslationKey } from '@/i18n/translate';
import { useI18n, useT } from '@/i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import ModernSpinner from '@/components/ModernSpinner';
import ReviewPromptBanner from '@/components/ReviewPromptBanner';
import { useAppAccess } from '@/hooks/useAppAccess';
import { useAuth } from '@/contexts/AuthContext';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  usePortalJobQuery,
  usePortalJobsQuery,
  usePortalJobReviewQuery,
  useSubmitPortalJobReviewMutation,
} from '@/lib/server-state/hooks';
import { ApiError, type JobStatus } from '@/lib/api/client-api';
import { toast } from 'sonner';
import { Briefcase, Star, CheckCircle2, MapPin, ChevronLeft, ChevronRight } from 'lucide-react';

interface StarRatingInputProps {
  value: 0 | 1 | 2 | 3 | 4 | 5;
  onChange: (rating: 1 | 2 | 3 | 4 | 5) => void;
}

const StarRatingInput = ({ value, onChange }: StarRatingInputProps) => {
  const t = useT();
  const [hovered, setHovered] = useState(0);
  const displayed = hovered || value;
  return (
    <div className='flex gap-1' onMouseLeave={() => setHovered(0)}>
      {([1, 2, 3, 4, 5] as const).map((star) => (
        <button
          key={star}
          type='button'
          onMouseEnter={() => setHovered(star)}
          onClick={() => onChange(star)}
          className='rounded p-0.5 transition-transform hover:scale-110 focus:outline-none'
          aria-label={star === 1 ? t('jobs.rateOne') : t('jobs.rateOther', { count: star })}
        >
          <Star
            size={28}
            className={
              star <= displayed
                ? 'fill-amber-400 text-amber-400'
                : 'fill-transparent text-muted-foreground/40'
            }
          />
        </button>
      ))}
    </div>
  );
};

interface StarDisplayProps {
  rating: 1 | 2 | 3 | 4 | 5;
}

const StarDisplay = ({ rating }: StarDisplayProps) => (
  <div className='flex gap-0.5'>
    {([1, 2, 3, 4, 5] as const).map((star) => (
      <Star
        key={star}
        size={16}
        className={star <= rating ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-muted-foreground/30'}
      />
    ))}
  </div>
);

const statusStyles: Record<string, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-600',
  completed: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600',
  in_progress: 'border-blue-500/20 bg-blue-500/10 text-blue-600',
  cancelled: 'border-muted-foreground/30 bg-muted text-muted-foreground',
};

const statusLabels: Record<string, TranslationKey> = {
  pending: 'jobs.pending',
  completed: 'jobs.completed',
  in_progress: 'jobs.inProgress',
  cancelled: 'jobs.cancelled',
};

const STATUS_ALL = '__all__';
const PAGE_LIMIT = 20;

const ReviewDialogContent = ({
  jobId,
  jobTitle,
  onClose,
}: {
  jobId: string;
  jobTitle: string;
  onClose: () => void;
}) => {
  const t = useT();
  const { data: existingReview, isPending: isCheckingReview } = usePortalJobReviewQuery(jobId);
  const { mutateAsync: submitReview, isPending: isSubmitting } = useSubmitPortalJobReviewMutation();

  const [rating, setRating] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [comment, setComment] = useState('');
  const [ratingError, setRatingError] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0) {
      setRatingError(true);
      return;
    }
    setRatingError(false);
    try {
      await submitReview({ jobId, rating, comment: comment.trim() || undefined });
      setSubmitted(true);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        setSubmitted(true);
        return;
      }
      toast.error(error instanceof Error ? error.message : t('jobs.reviewFailed'));
    }
  };

  if (isCheckingReview) {
    return (
      <div className='flex items-center justify-center py-10'>
        <ModernSpinner size='sm' color='primary' />
      </div>
    );
  }

  const review = existingReview;
  const isReviewed = !!review || submitted;

  return (
    <div className='space-y-5'>
      {isReviewed ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className='space-y-4'>
          <div className='flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3'>
            <CheckCircle2 size={18} className='shrink-0 text-emerald-600' />
            <p className='text-sm font-medium text-emerald-700 dark:text-emerald-400'>
              {t('jobs.reviewSubmitted')}
            </p>
          </div>
          {review && (
            <div className='space-y-3 rounded-lg border border-border bg-muted/30 p-4'>
              <StarDisplay rating={review.rating} />
              {review.comment && (
                <p className='max-h-60 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]'>
                  {review.comment}
                </p>
              )}
            </div>
          )}
          <Button variant='outline' className='w-full' onClick={onClose}>
            {t('jobs.close')}
          </Button>
        </motion.div>
      ) : (
        <div className='space-y-5'>
          <div className='space-y-2'>
            <p className='text-sm font-medium'>{t('jobs.yourRating')}</p>
            <StarRatingInput value={rating} onChange={(r) => { setRating(r); setRatingError(false); }} />
            <AnimatePresence>
              {ratingError && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className='text-xs text-destructive'
                >
                  {t('jobs.ratingRequired')}
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          <div className='space-y-2'>
            <label htmlFor='review-comment' className='text-sm font-medium'>
              {t('jobs.comment')} <span className='text-muted-foreground'>{t('jobs.optional')}</span>
            </label>
            <textarea
              id='review-comment'
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1000}
              rows={4}
              placeholder={t('jobs.howWas', { title: jobTitle })}
              className='w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring'
            />
            <p className='text-end text-xs text-muted-foreground'>{comment.length}/1000</p>
          </div>

          <motion.div whileTap={{ scale: 0.97 }}>
            <Button
              onClick={() => void handleSubmit()}
              disabled={isSubmitting}
              className='gradient-bg w-full gap-2 text-primary-foreground'
              size='lg'
            >
              {isSubmitting ? <ModernSpinner size='sm' color='primary-foreground' /> : <Star size={16} />}
              {t('jobs.submitReview')}
            </Button>
          </motion.div>
        </div>
      )}
    </div>
  );
};

const JobDetailDialogContent = ({ jobId }: { jobId: string }) => {
  const { t, language } = useI18n();
  const { data: job, isPending } = usePortalJobQuery(jobId);

  if (isPending || !job) {
    return (
      <div className='flex items-center justify-center py-10'>
        <ModernSpinner size='sm' color='primary' />
      </div>
    );
  }

  return (
    <div className='space-y-4'>
      <Badge
        variant='outline'
        className={statusStyles[job.status] ?? 'border-border bg-muted text-foreground'}
      >
        {statusLabels[job.status] ? t(statusLabels[job.status]) : job.status}
      </Badge>

      {job.description && (
        <p className='whitespace-pre-line [overflow-wrap:anywhere] text-sm leading-relaxed text-foreground'>{job.description}</p>
      )}

      <div className='space-y-2 text-sm'>
        <div className='flex justify-between'>
          <span className='text-muted-foreground'>{t('jobs.scheduled')}</span>
          <span>{job.scheduledDate}</span>
        </div>
        {job.location && (
          <div className='flex justify-between gap-4'>
            <span className='shrink-0 text-muted-foreground'>{t('jobs.location')}</span>
            <span className='flex min-w-0 items-center gap-1 text-end [overflow-wrap:anywhere]'>
              <MapPin size={12} className='shrink-0' /> {job.location}
            </span>
          </div>
        )}
        {typeof job.price === 'number' && (
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>{t('jobs.price')}</span>
            <span>{job.price.toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
        {job.startedAt && (
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>{t('jobs.started')}</span>
            <span>{job.startedAt}</span>
          </div>
        )}
        {job.completedAt && (
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>{t('jobs.completedAt')}</span>
            <span>{job.completedAt}</span>
          </div>
        )}
      </div>

      {job.notes && (
        <div className='space-y-1 rounded-lg border border-border bg-muted/30 p-3'>
          <p className='text-xs font-medium text-muted-foreground'>{t('jobs.notes')}</p>
          <p className='whitespace-pre-line [overflow-wrap:anywhere] text-sm text-foreground'>{job.notes}</p>
        </div>
      )}
    </div>
  );
};

const PortalJobs = () => {
  const t = useT();
  const [status, setStatus] = useState<JobStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const { data, isPending } = usePortalJobsQuery({ status, page, limit: PAGE_LIMIT });
  const jobRows = data?.jobs ?? [];
  const meta = data?.meta;
  const isInitialLoading = isPending && !data;

  const canReview = useAppAccess().isModuleOn('reviews');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [detailJobId, setDetailJobId] = useState<string | null>(null);
  const selectedJob = jobRows.find((j) => j.id === selectedJobId) ?? null;
  const { auth, switchBusiness } = useAuth();
  const handledReviewLink = useRef(false);

  // A review link (email, notification, banner) opens that job's review form. A link for
  // another of the client's businesses first switches to it and comes back here.
  useEffect(() => {
    if (handledReviewLink.current || !auth.businessId) return;
    handledReviewLink.current = true;
    const params = new URLSearchParams(window.location.search);
    const reviewJobId = params.get('review');
    if (!reviewJobId) return;
    const linkBusinessId = params.get('business');
    if (
      linkBusinessId &&
      linkBusinessId !== auth.businessId &&
      auth.businesses.some((business) => business.id === linkBusinessId)
    ) {
      void switchBusiness(linkBusinessId, `/jobs?review=${encodeURIComponent(reviewJobId)}`).catch(
        () => toast.error(t('reviewPrompt.switchFailed'))
      );
      return;
    }
    params.delete('review');
    params.delete('business');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    // Opened after this render, once the link has been read from the address bar.
    const timer = setTimeout(() => setSelectedJobId(reviewJobId), 0);
    return () => clearTimeout(timer);
  }, [auth.businessId, auth.businesses, switchBusiness, t]);

  return (
    <div className='space-y-6'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className='text-2xl font-bold'>{t('jobs.title')}</h1>
        <p className='text-muted-foreground'>{t('jobs.subtitle')}</p>
      </motion.div>

      <ReviewPromptBanner onReview={setSelectedJobId} />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05, duration: 0.4 }}
        className='flex flex-wrap items-center gap-2'
      >
        <Select
          value={status ?? STATUS_ALL}
          onValueChange={(v) => {
            setStatus(v === STATUS_ALL ? undefined : (v as JobStatus));
            setPage(1);
          }}
        >
          <SelectTrigger className='w-40'>
            <SelectValue placeholder={t('jobs.allStatuses')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={STATUS_ALL}>{t('jobs.allStatuses')}</SelectItem>
            <SelectItem value='pending'>{t('jobs.pending')}</SelectItem>
            <SelectItem value='in_progress'>{t('jobs.inProgress')}</SelectItem>
            <SelectItem value='completed'>{t('jobs.completed')}</SelectItem>
            <SelectItem value='cancelled'>{t('jobs.cancelled')}</SelectItem>
          </SelectContent>
        </Select>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
      >
        <Card>
          <CardContent className='p-0'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('jobs.job')}</TableHead>
                  <TableHead>{t('jobs.date')}</TableHead>
                  <TableHead>{t('jobs.location')}</TableHead>
                  <TableHead>{t('jobs.status')}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isInitialLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className='py-10'>
                      <div className='flex items-center justify-center gap-2 text-muted-foreground'>
                        <ModernSpinner size='sm' color='primary' />
                        <span className='text-sm'>{t('jobs.loading')}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : jobRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className='py-10 text-center text-muted-foreground'>
                      {t('jobs.empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  jobRows.map((job, i) => (
                    <motion.tr
                      key={job.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.15 + i * 0.04, duration: 0.3 }}
                      className='cursor-pointer border-b border-border transition-colors hover:bg-muted/50'
                      onClick={() => setDetailJobId(job.id)}
                    >
                      <TableCell>
                        <div className='flex items-center gap-2'>
                          <Briefcase className='h-4 w-4 text-primary' />
                          <span className='font-medium'>{job.title}</span>
                        </div>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>{job.scheduledDate}</TableCell>
                      <TableCell className='text-muted-foreground'>{job.location ?? '--'}</TableCell>
                      <TableCell>
                        <Badge
                          variant='outline'
                          className={statusStyles[job.status] ?? 'border-border bg-muted text-foreground'}
                        >
                          {statusLabels[job.status] ? t(statusLabels[job.status]) : job.status}
                        </Badge>
                      </TableCell>
                      <TableCell className='text-end'>
                        {job.status === 'completed' && canReview && (
                          <Button
                            size='sm'
                            variant='outline'
                            className='gap-1.5 border-primary/30 text-primary hover:bg-primary/10'
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedJobId(job.id);
                            }}
                          >
                            <Star size={12} /> {t('jobs.review')}
                          </Button>
                        )}
                      </TableCell>
                    </motion.tr>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {meta && meta.totalPages > 1 && (
          <div className='flex items-center justify-between pt-3'>
            <p className='text-sm text-muted-foreground'>
              {t('jobs.pageOf', { page: meta.page, total: meta.totalPages })}
            </p>
            <div className='flex gap-2'>
              <Button
                size='sm'
                variant='outline'
                disabled={!meta.hasPreviousPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} /> {t('jobs.prev')}
              </Button>
              <Button
                size='sm'
                variant='outline'
                disabled={!meta.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                {t('jobs.next')} <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        )}
      </motion.div>

      <Dialog
        open={!!selectedJobId && canReview}
        onOpenChange={(open) => !open && setSelectedJobId(null)}
      >
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Star className='h-5 w-5 shrink-0 text-primary' />
              <span className='min-w-0 [overflow-wrap:anywhere]'>
                {selectedJob?.title ?? t('jobs.leaveReview')}
              </span>
            </DialogTitle>
            <DialogDescription>
              {t('jobs.reviewBody')}
            </DialogDescription>
          </DialogHeader>

          {selectedJobId && (
            <ReviewDialogContent
              jobId={selectedJobId}
              jobTitle={selectedJob?.title ?? ''}
              onClose={() => setSelectedJobId(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailJobId} onOpenChange={(open) => !open && setDetailJobId(null)}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <Briefcase className='h-5 w-5 shrink-0 text-primary' />
              <span className='min-w-0 [overflow-wrap:anywhere]'>
                {jobRows.find((j) => j.id === detailJobId)?.title ?? t('jobs.details')}
              </span>
            </DialogTitle>
          </DialogHeader>

          {detailJobId && <JobDetailDialogContent jobId={detailJobId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PortalJobs;
