'use client';

import { useT } from '@/i18n/I18nProvider';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePortalTwoFactorStatusQuery } from '@/lib/server-state/hooks';
import { SECURITY_HREF, SECURITY_SETUP_HREF } from '@/lib/two-factor';

const DISMISS_KEY_PREFIX = 'servixos-2fa-reminder-dismissed:';

// sessionStorage, so "Not now" lasts for this browser session only and the reminder returns later.
const readDismissed = (key: string): boolean => {
  try {
    return typeof window !== 'undefined' && window.sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

const writeDismissed = (key: string): void => {
  try {
    window.sessionStorage.setItem(key, '1');
  } catch {
    // Storage can be unavailable (e.g. privacy mode); dismissal then lasts until reload.
  }
};

const TwoFactorReminderBanner = () => {
  const t = useT();
  const { auth } = useAuth();
  const pathname = usePathname();
  const { data: status } = usePortalTwoFactorStatusQuery();
  const dismissKey = `${DISMISS_KEY_PREFIX}${auth.clientId}`;
  const [dismissed, setDismissed] = useState(() => readDismissed(dismissKey));

  // Only shown once the status is known to be off: never flashes while loading, on error, or once enabled.
  const visible = status?.enabled === false && !dismissed && pathname !== SECURITY_HREF;

  const handleDismiss = () => {
    writeDismissed(dismissKey);
    setDismissed(true);
  };

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          key='two-factor-reminder'
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className='overflow-hidden'
        >
          <div
            role='region'
            aria-label={t('twoFactor.reminderLabel')}
            className='mb-4 flex items-center gap-3 rounded-xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-3 py-2.5 sm:mb-5 sm:px-4'
          >
            <div className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary'>
              <ShieldCheck className='h-4 w-4' />
            </div>
            <p className='min-w-0 flex-1 text-sm'>
              <span className='font-medium'>{t('twoFactor.reminder')}</span>{' '}
              <span className='hidden text-muted-foreground md:inline'>
                {t('twoFactor.reminderBody')}
              </span>
            </p>
            <Link
              href={SECURITY_SETUP_HREF}
              className='inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90'
            >
              <span className='sm:hidden'>{t('twoFactor.setUp')}</span>
              <span className='hidden sm:inline'>{t('twoFactor.setUpNow')}</span>
              <ArrowRight className='h-3.5 w-3.5' />
            </Link>
            <button
              type='button'
              onClick={handleDismiss}
              aria-label={t('twoFactor.dismissReminder')}
              title={t('twoFactor.notNow')}
              className='shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
            >
              <X className='h-4 w-4' />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default TwoFactorReminderBanner;
