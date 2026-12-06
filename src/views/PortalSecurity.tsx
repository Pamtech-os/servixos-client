'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ChevronDown,
  KeyRound,
  LogIn,
  QrCode,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import ModernSpinner from '@/components/ModernSpinner';
import DisableTwoFactorDialog from '@/components/two-factor/DisableTwoFactorDialog';
import RegenerateRecoveryCodesDialog from '@/components/two-factor/RegenerateRecoveryCodesDialog';
import SetupTwoFactorDialog from '@/components/two-factor/SetupTwoFactorDialog';
import { usePortalTwoFactorStatusQuery } from '@/lib/server-state/hooks';
import { AUTHENTICATOR_APPS, LOW_RECOVERY_CODES_THRESHOLD } from '@/lib/two-factor';

type ActiveDialog = 'setup' | 'disable' | 'recovery' | null;

const HOW_IT_WORKS = [
  {
    icon: Smartphone,
    title: 'Get an authenticator app',
    body: `Install a free app on your phone, such as ${AUTHENTICATOR_APPS.slice(0, 2).join(' or ')}.`,
  },
  {
    icon: QrCode,
    title: 'Scan a QR code',
    body: 'Click Turn on, confirm your password and scan the code we show you.',
  },
  {
    icon: KeyRound,
    title: 'Save your recovery codes',
    body: 'Keep the 10 backup codes somewhere safe in case you lose your phone.',
  },
  {
    icon: LogIn,
    title: 'Sign in with a code',
    body: 'From then on, enter the 6-digit code from your app after your password.',
  },
] as const;

const FAQ = [
  {
    question: 'What is two-factor authentication?',
    answer:
      'It adds a second check when you sign in. As well as your password, you enter a 6-digit code from an app on your phone. Even if someone learns your password, they can’t get in without your phone.',
  },
  {
    question: 'Which authenticator app should I use?',
    answer: `Any app that supports time-based codes works, for example ${AUTHENTICATOR_APPS.join(', ')}. They’re free on the App Store and Google Play.`,
  },
  {
    question: 'Will I need a code every time?',
    answer:
      'Only when you sign in. Once you’re signed in on a device you stay signed in as usual until you sign out.',
  },
  {
    question: 'What if I get a new phone or lose mine?',
    answer:
      'Sign in with one of your recovery codes instead of an app code. Then turn two-factor authentication off and on again here to link your new phone.',
  },
  {
    question: 'What if I lose my phone and my recovery codes?',
    answer:
      'You won’t be able to sign in on your own. Contact your service provider: support can reset two-factor authentication once they’ve confirmed who you are, and you’ll get an email when it’s done.',
  },
  {
    question: 'Does resetting my password turn it off?',
    answer: 'No. After a password reset you still need a code from your app to sign in.',
  },
] as const;

const formatEnabledAt = (value: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
};

const readSetupParam = (): boolean =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('setup') === '1';

const HowItWorks = () => (
  <ol className='grid gap-3 sm:grid-cols-2'>
    {HOW_IT_WORKS.map((step, index) => (
      <li key={step.title} className='flex gap-3 rounded-lg border border-border bg-muted/30 p-3'>
        <div className='relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
          <step.icon className='h-4 w-4' />
          <span className='absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground'>
            {index + 1}
          </span>
        </div>
        <div className='min-w-0 space-y-0.5'>
          <p className='text-sm font-medium'>{step.title}</p>
          <p className='text-xs text-muted-foreground'>{step.body}</p>
        </div>
      </li>
    ))}
  </ol>
);

const TwoFactorCard = () => {
  const router = useRouter();
  const { data: status, isPending, isError, refetch, isFetching } = usePortalTwoFactorStatusQuery();
  const [activeDialog, setActiveDialog] = useState<ActiveDialog>(() =>
    readSetupParam() ? 'setup' : null
  );
  const closeDialog = useCallback(() => setActiveDialog(null), []);

  useEffect(() => {
    if (readSetupParam()) router.replace('/security', { scroll: false });
  }, [router]);

  const enabledAt = formatEnabledAt(status?.enabledAt ?? null);
  const lowOnCodes = Boolean(
    status?.enabled && status.recoveryCodesRemaining <= LOW_RECOVERY_CODES_THRESHOLD
  );

  return (
    <Card className='border border-border'>
      <CardContent className='space-y-5 p-4 sm:p-6'>
        <div className='flex items-start gap-3'>
          <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10'>
            <ShieldCheck className='h-5 w-5 text-primary' />
          </div>
          <div className='min-w-0 flex-1 space-y-1'>
            <div className='flex flex-wrap items-center gap-2'>
              <h2 className='text-base font-semibold sm:text-lg'>Two-factor authentication</h2>
              {status && (
                <Badge
                  variant={status.enabled ? 'default' : 'outline'}
                  className={status.enabled ? 'bg-emerald-500 hover:bg-emerald-500' : ''}
                >
                  {status.enabled ? 'On' : 'Off'}
                </Badge>
              )}
            </div>
            <p className='text-sm text-muted-foreground'>
              {status?.enabled
                ? 'Your account is protected. When you sign in, you’ll enter your password and then a code from your authenticator app.'
                : 'Add a second step to signing in so only you can get into your account, even if someone learns your password.'}
            </p>
          </div>
        </div>

        {isPending ? (
          <div className='flex items-center gap-2 text-sm text-muted-foreground'>
            <ModernSpinner size='sm' color='primary' /> Loading status...
          </div>
        ) : isError ? (
          <div className='flex flex-wrap items-center gap-3 text-sm'>
            <p className='text-destructive'>Couldn&apos;t load your two-factor status.</p>
            <Button variant='outline' size='sm' onClick={() => void refetch()} disabled={isFetching}>
              Try again
            </Button>
          </div>
        ) : status.enabled ? (
          <>
            <dl className='grid gap-3 text-sm sm:grid-cols-2'>
              {enabledAt && (
                <div>
                  <dt className='text-muted-foreground'>Turned on</dt>
                  <dd className='font-medium'>{enabledAt}</dd>
                </div>
              )}
              <div>
                <dt className='text-muted-foreground'>Recovery codes left</dt>
                <dd className='font-medium'>{status.recoveryCodesRemaining} of 10</dd>
              </div>
            </dl>

            {lowOnCodes && (
              <div className='flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
                <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0' />
                <p>
                  {status.recoveryCodesRemaining === 0
                    ? 'You have no recovery codes left.'
                    : `You have only ${status.recoveryCodesRemaining} recovery code${
                        status.recoveryCodesRemaining === 1 ? '' : 's'
                      } left.`}{' '}
                  Click <span className='font-medium'>New recovery codes</span> to get a fresh set so
                  you don&apos;t get locked out if you lose your phone.
                </p>
              </div>
            )}

            <div className='flex flex-col gap-2 sm:flex-row'>
              <Button variant='outline' onClick={() => setActiveDialog('recovery')}>
                <KeyRound /> New recovery codes
              </Button>
              <Button
                variant='outline'
                className='text-destructive hover:text-destructive'
                onClick={() => setActiveDialog('disable')}
              >
                <ShieldOff /> Turn off
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className='space-y-3'>
              <p className='text-sm font-medium'>How it works</p>
              <HowItWorks />
            </div>
            <Button
              className='gradient-bg w-full text-primary-foreground sm:w-auto'
              onClick={() => setActiveDialog('setup')}
            >
              <ShieldCheck /> Turn on
            </Button>
          </>
        )}
      </CardContent>

      {activeDialog === 'setup' && status && !status.enabled && (
        <SetupTwoFactorDialog onClose={closeDialog} />
      )}
      {activeDialog === 'disable' && <DisableTwoFactorDialog onClose={closeDialog} />}
      {activeDialog === 'recovery' && <RegenerateRecoveryCodesDialog onClose={closeDialog} />}
    </Card>
  );
};

const FaqItem = ({ question, answer }: { question: string; answer: string }) => {
  const [open, setOpen] = useState(false);

  return (
    <li className='border-b border-border last:border-b-0'>
      <button
        type='button'
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className='flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium'
      >
        {question}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.p
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className='overflow-hidden pb-3 text-sm text-muted-foreground'
          >
            {answer}
          </motion.p>
        )}
      </AnimatePresence>
    </li>
  );
};

const PortalSecurity = () => (
  <div className='space-y-5 sm:space-y-6'>
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <h1 className='text-xl font-bold sm:text-2xl'>Security</h1>
      <p className='text-sm text-muted-foreground sm:text-base'>Manage how you sign in to your account</p>
    </motion.div>

    <div className='max-w-2xl space-y-5'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
      >
        <TwoFactorCard />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
      >
        <Card className='border border-border'>
          <CardContent className='p-4 sm:p-6'>
            <h2 className='mb-1 text-base font-semibold'>Common questions</h2>
            <ul>
              {FAQ.map((item) => (
                <FaqItem key={item.question} question={item.question} answer={item.answer} />
              ))}
            </ul>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  </div>
);

export default PortalSecurity;
