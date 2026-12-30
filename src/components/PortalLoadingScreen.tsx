'use client';

import { useSyncExternalStore } from 'react';
import { Loader2 } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';

/**
 * Session storage key holding the business being switched to. Switching
 * reloads the portal, so the indicator shown before the reload is shown
 * again by the new page until it is ready, with no blank screen between.
 */
export const SWITCHING_TO_KEY = 'portal:switching-to';

/** Remembers the business being switched to, for the page that loads next. */
export function rememberSwitch(businessName: string): void {
  try {
    sessionStorage.setItem(SWITCHING_TO_KEY, businessName);
  } catch {
    // Private mode or storage full: the new page just shows the plain loading text.
  }
}

/** Forgets the switch once the new business has loaded. */
export function forgetSwitch(): void {
  try {
    sessionStorage.removeItem(SWITCHING_TO_KEY);
  } catch {
    // Nothing stored.
  }
}

/** The stored value never changes while this page is open, so there is nothing to subscribe to. */
const noSubscribe = () => () => {};

function readSwitchingTo(): string | null {
  try {
    return sessionStorage.getItem(SWITCHING_TO_KEY);
  } catch {
    return null;
  }
}

interface PortalLoadingScreenProps {
  /** The business being switched to; when absent, a switch in progress is read from storage. */
  businessName?: string;
  /** Covers the page (fixed) instead of filling the layout. */
  overlay?: boolean;
}

/** Full-screen spinner while the portal loads or moves to another business. */
export default function PortalLoadingScreen({ businessName, overlay }: PortalLoadingScreenProps) {
  const t = useT();
  // Storage does not exist while the page is rendered on the server, so the server snapshot is null.
  const storedName = useSyncExternalStore(noSubscribe, readSwitchingTo, () => null);
  const name = businessName ?? storedName;
  return (
    <div
      role='status'
      aria-live='polite'
      className={`${
        overlay
          ? 'fixed inset-0 z-[100] bg-background/90 backdrop-blur-sm'
          : 'min-h-screen bg-background'
      } flex flex-col items-center justify-center gap-3`}
    >
      <Loader2 className='h-8 w-8 animate-spin text-primary' aria-hidden='true' />
      <p className='text-sm text-muted-foreground'>
        {name ? t('header.switchingTo', { name }) : t('common.loadingPortal')}
      </p>
    </div>
  );
}
