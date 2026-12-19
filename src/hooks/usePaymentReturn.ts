'use client';

import { useEffect, useRef } from 'react';

// Stripe's webhook records the payment a few seconds after the client lands back here.
const WEBHOOK_SETTLE_MS = 3000;

/**
 * For a page Stripe sent the client back to after paying (`justPaid`, read from `?{param}=` by
 * the route): drops the flag from the address bar so a reload doesn't repeat the thank-you, and
 * refetches once after the webhook has had time to land. An unchanged balance before then is
 * expected, not a failure.
 */
export function usePaymentReturn(justPaid: boolean, param: string, refetch: () => unknown) {
  const refetchRef = useRef(refetch);

  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    if (!justPaid) return;
    const params = new URLSearchParams(window.location.search);
    params.delete(param);
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    const timer = setTimeout(() => refetchRef.current(), WEBHOOK_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [justPaid, param]);
}
