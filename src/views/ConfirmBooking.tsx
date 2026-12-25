'use client';

import { rich } from '@/i18n/rich';
import { useT } from '@/i18n/I18nProvider';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { CalendarDays, CircleAlert, MailCheck, ShieldCheck } from 'lucide-react';
import ModernSpinner from '@/components/ModernSpinner';
import ThemeToggle from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import servixLogo from '@/assets/servix-logo.png';
import { ApiError } from '@/lib/api/client-api';
import { confirmBookingEmail, type PortalBookingConfirmation } from '@/lib/api/portal-api';
import { useProcessingWhile } from '@/lib/processing/store';

type State =
  | { status: 'missing' }
  | { status: 'ready'; token: string; error?: string }
  | { status: 'confirming'; token: string }
  | { status: 'confirmed'; booking: PortalBookingConfirmation }
  | { status: 'invalid'; message: string };

const ConfirmBooking = ({ token }: { token: string }) => {
  const t = useT();
  const [state, setState] = useState<State>(() =>
    token ? { status: 'ready', token } : { status: 'missing' }
  );
  useProcessingWhile('confirmingBooking', state.status === 'confirming');

  useEffect(() => {
    // Drop the single-use token from the address bar and history once it is in memory.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // Confirming takes a click rather than running on load, so email link scanners can't use the token.
  const handleConfirm = async () => {
    if (state.status !== 'ready') return;
    const { token } = state;
    setState({ status: 'confirming', token });

    try {
      setState({ status: 'confirmed', booking: await confirmBookingEmail(token) });
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 400) {
        setState({ status: 'invalid', message: error.message || t('booking.invalidLink') });
        return;
      }
      const message =
        error instanceof ApiError && error.statusCode === 429
          ? t('booking.tooMany')
          : t('booking.failed');
      setState({ status: 'ready', token, error: message });
    }
  };

  return (
    <div className='relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4'>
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

          {(state.status === 'ready' || state.status === 'confirming') && (
            <div className='flex flex-col items-center gap-4 text-center'>
              <MailCheck className='h-9 w-9 text-primary' />
              <h1 className='font-display text-xl font-bold'>{t('booking.title')}</h1>
              <p className='text-sm text-muted-foreground'>
                {t('booking.body')}
              </p>
              {state.status === 'ready' && state.error && (
                <p className='text-sm text-destructive'>{state.error}</p>
              )}
              <Button
                className='w-full gradient-bg text-primary-foreground'
                onClick={() => void handleConfirm()}
                disabled={state.status === 'confirming'}
              >
                {state.status === 'confirming' ? (
                  <ModernSpinner size='sm' color='primary-foreground' />
                ) : (
                  t('booking.confirm')
                )}
              </Button>
            </div>
          )}

          {state.status === 'confirmed' && (
            <div className='flex flex-col items-center gap-4 text-center'>
              <ShieldCheck className='h-9 w-9 text-emerald-500' />
              <h1 className='font-display text-xl font-bold'>{t('booking.confirmed')}</h1>
              <p className='text-sm text-muted-foreground'>
                {state.booking.businessName
                  ? t('booking.hasBooking', { business: state.booking.businessName })
                  : t('booking.received')}{' '}
                {rich(
                  t(state.booking.hasAccount ? 'booking.hasAccount' : 'booking.checkInbox'),
                  {
                    email: (
                      <span className='font-medium text-foreground'>
                        {state.booking.clientEmail || t('booking.yourInbox')}
                      </span>
                    ),
                  }
                )}
              </p>

              {(state.booking.service || state.booking.requestedDate) && (
                <dl className='w-full space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-start text-sm'>
                  {state.booking.service && (
                    <div className='flex justify-between gap-4'>
                      <dt className='text-muted-foreground'>{t('booking.service')}</dt>
                      <dd className='text-end font-medium'>{state.booking.service}</dd>
                    </div>
                  )}
                  {state.booking.requestedDate && (
                    <div className='flex justify-between gap-4'>
                      <dt className='flex items-center gap-1.5 text-muted-foreground'>
                        <CalendarDays className='h-3.5 w-3.5' /> {t('booking.requestedFor')}
                      </dt>
                      <dd className='text-end font-medium'>{state.booking.requestedDate}</dd>
                    </div>
                  )}
                </dl>
              )}

              <Button asChild variant='outline' className='w-full'>
                <Link href='/login'>{t('booking.goSignIn')}</Link>
              </Button>
              {state.booking.hasAccount && (
                <Link
                  href='/forgot-password'
                  className='text-sm font-medium text-primary hover:underline'
                >
                  {t('booking.forgotPassword')}
                </Link>
              )}
            </div>
          )}

          {(state.status === 'invalid' || state.status === 'missing') && (
            <div className='flex flex-col items-center gap-4 text-center'>
              <CircleAlert className='h-9 w-9 text-amber-500' />
              <h1 className='font-display text-xl font-bold'>{t('booking.notValid')}</h1>
              <p className='text-sm text-muted-foreground'>
                {state.status === 'invalid'
                  ? state.message
                  : t('booking.missingCode')}
              </p>
              <Button asChild variant='outline' className='w-full'>
                <Link href='/login'>{t('booking.goSignIn')}</Link>
              </Button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ConfirmBooking;
