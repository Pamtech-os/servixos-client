'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useMutationState } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import ModernSpinner from '@/components/ModernSpinner';
import { useT } from '@/i18n/I18nProvider';
import { processingStore, type ProcessingKind } from '@/lib/processing/store';

// Quick requests finish before this, so they don't flash a modal.
const SHOW_DELAY_MS = 300;

// Keys that could close the dialog underneath or press a control behind the modal.
const BLOCKED_KEYS = new Set(['Escape', 'Enter', ' ', 'Tab']);

const NO_KINDS: readonly ProcessingKind[] = [];

/** One modal for every slow operation, so the client always sees that something is happening. */
export default function ProcessingOverlay() {
  const t = useT();
  const pendingMutations = useMutationState({
    filters: { status: 'pending', predicate: (mutation) => !!mutation.options.meta?.processing },
    select: (mutation) => mutation.options.meta?.processing as ProcessingKind,
  });
  const tracked = useSyncExternalStore(
    processingStore.subscribe,
    processingStore.getSnapshot,
    () => NO_KINDS
  );
  const kind = tracked.at(-1) ?? pendingMutations.at(-1) ?? null;

  const [visibleKind, setVisibleKind] = useState<ProcessingKind | null>(null);
  useEffect(() => {
    if (!kind) return;
    const timer = setTimeout(() => setVisibleKind(kind), SHOW_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setVisibleKind(null);
    };
  }, [kind]);

  const shown = kind && visibleKind === kind ? kind : null;

  // Capture on window runs before Radix's document listeners.
  useEffect(() => {
    if (!shown) return;
    const block = (event: KeyboardEvent) => {
      if (!BLOCKED_KEYS.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', block, true);
    return () => window.removeEventListener('keydown', block, true);
  }, [shown]);

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          key='processing'
          role='alertdialog'
          aria-modal='true'
          aria-busy='true'
          aria-labelledby='processing-title'
          aria-describedby='processing-body'
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          // Radix dialogs set pointer-events: none on the body; stopping the event keeps a click
          // here from counting as "outside" an open dialog and closing it.
          onPointerDown={(event) => event.stopPropagation()}
          className='pointer-events-auto fixed inset-0 z-[200] flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm'
        >
          <motion.div
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            className='flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center shadow-2xl'
          >
            <div className='flex h-12 w-12 items-center justify-center rounded-full bg-primary/10'>
              <ModernSpinner size='lg' color='primary' />
            </div>
            <div className='space-y-1.5' aria-live='polite'>
              <p id='processing-title' className='text-base font-semibold'>
                {t(`processing.${shown}.title`)}
              </p>
              <p id='processing-body' className='text-sm text-muted-foreground'>
                {t(`processing.${shown}.body`)}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
