'use client';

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

type State =
  | { status: 'missing' }
  | { status: 'ready'; token: string; error?: string }
  | { status: 'confirming'; token: string }
  | { status: 'confirmed'; booking: PortalBookingConfirmation }
  | { status: 'invalid'; message: string };

const INVALID_LINK_MESSAGE =
  'This confirmation link is invalid or has expired. If you already confirmed, check your inbox for your login details.';

const ConfirmBooking = ({ token }: { token: string }) => {
  const [state, setState] = useState<State>(() =>
    token ? { status: 'ready', token } : { status: 'missing' }
  );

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
        setState({ status: 'invalid', message: error.message || INVALID_LINK_MESSAGE });
        return;
      }
      const message =
        error instanceof ApiError && error.statusCode === 429
          ? 'Too many attempts. Please wait a minute and try again.'
          : 'We couldn’t confirm your booking right now. Please try again.';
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
              <h1 className='font-display text-xl font-bold'>Confirm your booking</h1>
              <p className='text-sm text-muted-foreground'>
                Confirm that this is your email address to complete your booking. We’ll then email you
                the details to sign in to your client portal.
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
                  'Confirm my booking'
                )}
              </Button>
            </div>
          )}

          {state.status === 'confirmed' && (
            <div className='flex flex-col items-center gap-4 text-center'>
              <ShieldCheck className='h-9 w-9 text-emerald-500' />
              <h1 className='font-display text-xl font-bold'>Booking confirmed</h1>
              <p className='text-sm text-muted-foreground'>
                {state.booking.businessName
                  ? `${state.booking.businessName} has your booking.`
                  : 'Your booking has been received.'}{' '}
                Check{' '}
                <span className='font-medium text-foreground'>
                  {state.booking.clientEmail || 'your inbox'}
                </span>{' '}
                for your client portal login details.
              </p>

              {(state.booking.service || state.booking.requestedDate) && (
                <dl className='w-full space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-left text-sm'>
                  {state.booking.service && (
                    <div className='flex justify-between gap-4'>
                      <dt className='text-muted-foreground'>Service</dt>
                      <dd className='text-right font-medium'>{state.booking.service}</dd>
                    </div>
                  )}
                  {state.booking.requestedDate && (
                    <div className='flex justify-between gap-4'>
                      <dt className='flex items-center gap-1.5 text-muted-foreground'>
                        <CalendarDays className='h-3.5 w-3.5' /> Requested for
                      </dt>
                      <dd className='text-right font-medium'>{state.booking.requestedDate}</dd>
                    </div>
                  )}
                </dl>
              )}

              <Button asChild variant='outline' className='w-full'>
                <Link href='/login'>Go to sign in</Link>
              </Button>
            </div>
          )}

          {(state.status === 'invalid' || state.status === 'missing') && (
            <div className='flex flex-col items-center gap-4 text-center'>
              <CircleAlert className='h-9 w-9 text-amber-500' />
              <h1 className='font-display text-xl font-bold'>Link not valid</h1>
              <p className='text-sm text-muted-foreground'>
                {state.status === 'invalid'
                  ? state.message
                  : 'This link is missing its confirmation code. Open the link from your email again.'}
              </p>
              <Button asChild variant='outline' className='w-full'>
                <Link href='/login'>Go to sign in</Link>
              </Button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ConfirmBooking;
