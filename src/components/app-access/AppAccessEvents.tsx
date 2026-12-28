'use client';

import { useAppAccessEvents } from '@/hooks/useAppAccess';

/** Mounted once, app-wide: see useAppAccessEvents. */
export default function AppAccessEvents() {
  useAppAccessEvents();
  return null;
}
