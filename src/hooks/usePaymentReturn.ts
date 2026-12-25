'use client';

import { useEffect, useRef } from 'react';
import { trackProcessing } from '@/lib/processing/store';

// Without a session id to confirm, wait for Stripe's webhook to record the payment.
const WEBHOOK_SETTLE_MS = 3000;

/**
 * For a page Stripe sent the client back to after paying (`justPaid`, read from `?{param}=` by
 * the route). Drops the return flags from the address bar so a reload doesn't repeat the
 * thank-you, asks the API to record the payment from the Checkout `sessionId` Stripe put in the
 * URL, then refreshes. Confirming is safe to repeat; if it fails, the webhook still records it.
 */
export function usePaymentReturn(
  justPaid: boolean,
  param: string,
  sessionId: string | undefined,
  confirm: (sessionId: string) => Promise<unknown>,
  refresh: () => unknown
) {
  const confirmRef = useRef(confirm);
  const refreshRef = useRef(refresh);

  useEffect(() => {
    confirmRef.current = confirm;
    refreshRef.current = refresh;
  }, [confirm, refresh]);

  useEffect(() => {
    if (!justPaid) return;
    const params = new URLSearchParams(window.location.search);
    params.delete(param);
    params.delete('session_id');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);

    let cancelled = false;
    const settle = async () => {
      if (sessionId) {
        try {
          await trackProcessing('confirmingPayment', confirmRef.current(sessionId));
        } catch {
          // The webhook records the payment; the refresh below shows it once it has.
        }
      }
      if (!cancelled) refreshRef.current();
    };
    const timer = setTimeout(() => void settle(), sessionId ? 0 : WEBHOOK_SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [justPaid, param, sessionId]);
}
