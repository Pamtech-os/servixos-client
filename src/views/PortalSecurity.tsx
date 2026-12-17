'use client';

import { rich } from '@/i18n/rich';
import type { TranslationKey } from '@/i18n/translate';
import { useI18n } from '@/i18n/I18nProvider';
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
  { icon: Smartphone, title: 'security.how1Title', body: 'security.how1Body' },
  { icon: QrCode, title: 'security.how2Title', body: 'security.how2Body' },
  { icon: KeyRound, title: 'security.how3Title', body: 'security.how3Body' },
  { icon: LogIn, title: 'security.how4Title', body: 'security.how4Body' },
] as const satisfies readonly { icon: unknown; title: TranslationKey; body: TranslationKey }[];

// Question/answer key pairs; answers that list apps get them filled in at render.
const FAQ = [
  ['security.q1', 'security.a1'],
  ['security.q2', 'security.a2'],
  ['security.q3', 'security.a3'],
  ['security.q4', 'security.a4'],
  ['security.q5', 'security.a5'],
  ['security.q6', 'security.a6'],
] as const satisfies readonly (readonly [TranslationKey, TranslationKey])[];

const formatApps = (
  apps: readonly string[],
  language: string,
  type: 'conjunction' | 'disjunction'
) => new Intl.ListFormat(language, { type }).format(apps);

const formatEnabledAt = (value: string | null, language: string): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(language, { year: 'numeric', month: 'short', day: 'numeric' });
};

const readSetupParam = (): boolean =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('setup') === '1';

const HowItWorks = () => {
  const { t, language } = useI18n();
  const apps = formatApps(AUTHENTICATOR_APPS.slice(0, 2), language, 'disjunction');
  return (
    <ol className='grid gap-3 sm:grid-cols-2'>
      {HOW_IT_WORKS.map((step, index) => (
        <li key={step.title} className='flex gap-3 rounded-lg border border-border bg-muted/30 p-3'>
          <div className='relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
            <step.icon className='h-4 w-4' />
            <span className='absolute -end-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground'>
              {index + 1}
            </span>
          </div>
          <div className='min-w-0 space-y-0.5'>
            <p className='text-sm font-medium'>{t(step.title)}</p>
            <p className='text-xs text-muted-foreground'>{t(step.body, { apps })}</p>
          </div>
        </li>
      ))}
    </ol>
  );
};

const TwoFactorCard = () => {
  const { t, language } = useI18n();
  const router = useRouter();
  const { data: status, isPending, isError, refetch, isFetching } = usePortalTwoFactorStatusQuery();
  const [activeDialog, setActiveDialog] = useState<ActiveDialog>(() =>
    readSetupParam() ? 'setup' : null
  );
  const closeDialog = useCallback(() => setActiveDialog(null), []);

  useEffect(() => {
    if (readSetupParam()) router.replace('/security', { scroll: false });
  }, [router]);

  const enabledAt = formatEnabledAt(status?.enabledAt ?? null, language);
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
              <h2 className='text-base font-semibold sm:text-lg'>{t('security.twoFactor')}</h2>
              {status && (
                <Badge
                  variant={status.enabled ? 'default' : 'outline'}
                  className={status.enabled ? 'bg-emerald-500 hover:bg-emerald-500' : ''}
                >
                  {status.enabled ? t('security.on') : t('security.off')}
                </Badge>
              )}
            </div>
            <p className='text-sm text-muted-foreground'>
              {status?.enabled ? t('security.protected') : t('security.unprotected')}
            </p>
          </div>
        </div>

        {isPending ? (
          <div className='flex items-center gap-2 text-sm text-muted-foreground'>
            <ModernSpinner size='sm' color='primary' /> {t('security.loading')}
          </div>
        ) : isError ? (
          <div className='flex flex-wrap items-center gap-3 text-sm'>
            <p className='text-destructive'>{t('security.loadFailed')}</p>
            <Button
              variant='outline'
              size='sm'
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              {t('security.tryAgain')}
            </Button>
          </div>
        ) : status.enabled ? (
          <>
            <dl className='grid gap-3 text-sm sm:grid-cols-2'>
              {enabledAt && (
                <div>
                  <dt className='text-muted-foreground'>{t('security.turnedOn')}</dt>
                  <dd className='font-medium'>{enabledAt}</dd>
                </div>
              )}
              <div>
                <dt className='text-muted-foreground'>{t('security.codesLeft')}</dt>
                <dd className='font-medium'>
                  {t('security.codesOf', { count: status.recoveryCodesRemaining })}
                </dd>
              </div>
            </dl>

            {lowOnCodes && (
              <div className='flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
                <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0' />
                <p>
                  {status.recoveryCodesRemaining === 0
                    ? t('security.noCodes')
                    : status.recoveryCodesRemaining === 1
                      ? t('security.fewCodesOne')
                      : t('security.fewCodesOther', { count: status.recoveryCodesRemaining })}{' '}
                  {rich(t('security.getFresh'), {
                    button: <span className='font-medium'>{t('security.newCodes')}</span>,
                  })}
                </p>
              </div>
            )}

            <div className='flex flex-col gap-2 sm:flex-row'>
              <Button variant='outline' onClick={() => setActiveDialog('recovery')}>
                <KeyRound /> {t('security.newCodes')}
              </Button>
              <Button
                variant='outline'
                className='text-destructive hover:text-destructive'
                onClick={() => setActiveDialog('disable')}
              >
                <ShieldOff /> {t('security.turnOff')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className='space-y-3'>
              <p className='text-sm font-medium'>{t('security.howItWorks')}</p>
              <HowItWorks />
            </div>
            <Button
              className='gradient-bg w-full text-primary-foreground sm:w-auto'
              onClick={() => setActiveDialog('setup')}
            >
              <ShieldCheck /> {t('security.turnOn')}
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
        className='flex w-full items-center justify-between gap-3 py-3 text-start text-sm font-medium'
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

const PortalSecurity = () => {
  const { t, language } = useI18n();
  return (
    <div className='space-y-5 sm:space-y-6'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className='text-xl font-bold sm:text-2xl'>{t('security.title')}</h1>
        <p className='text-sm text-muted-foreground sm:text-base'>{t('security.subtitle')}</p>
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
              <h2 className='mb-1 text-base font-semibold'>{t('security.faq')}</h2>
              <ul>
                {FAQ.map(([question, answer]) => (
                  <FaqItem
                    key={question}
                    question={t(question)}
                    answer={t(answer, {
                      apps: formatApps(AUTHENTICATOR_APPS, language, 'conjunction'),
                    })}
                  />
                ))}
              </ul>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default PortalSecurity;
