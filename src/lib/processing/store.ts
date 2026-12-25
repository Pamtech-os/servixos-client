'use client';

import { useEffect } from 'react';

/**
 * What the app-wide "processing" modal says while slow work runs. A mutation opts in with
 * `meta: { processing: '<kind>' }`; other work goes through `trackProcessing` or
 * `useProcessingWhile`.
 */
export type ProcessingKind =
  | 'redirecting'
  | 'confirmingPayment'
  | 'signing'
  | 'downloading'
  | 'submitting'
  | 'confirmingBooking';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { processing?: ProcessingKind };
  }
}

type Listener = () => void;

// Kinds in start order; the newest is the one on screen.
let tracked: readonly ProcessingKind[] = [];
const listeners = new Set<Listener>();

function add(kind: ProcessingKind) {
  tracked = [...tracked, kind];
  listeners.forEach((listener) => listener());
}

function remove(kind: ProcessingKind) {
  const index = tracked.lastIndexOf(kind);
  if (index === -1) return;
  tracked = tracked.filter((_, i) => i !== index);
  listeners.forEach((listener) => listener());
}

export const processingStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => tracked,
};

/** Shows the processing modal for as long as `work` runs, and passes its result through. */
export async function trackProcessing<T>(kind: ProcessingKind, work: Promise<T>): Promise<T> {
  add(kind);
  try {
    return await work;
  } finally {
    remove(kind);
  }
}

/** Shows the processing modal while `active` is true, e.g. until the browser leaves for Stripe. */
export function useProcessingWhile(kind: ProcessingKind, active: boolean) {
  useEffect(() => {
    if (!active) return;
    add(kind);
    return () => remove(kind);
  }, [kind, active]);
}
