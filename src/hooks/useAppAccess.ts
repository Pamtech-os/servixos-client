'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  appAccessApi,
  onApiErrorCode,
  type AppAvailability,
  type ClientModuleKey,
} from '@/lib/api/client-api';

export const APP_ACCESS_KEY = ['app-access'] as const;

/** Admin switches reach the API within 15 seconds; checking every minute keeps the portal close. */
const REFRESH_MS = 60_000;

/**
 * Whether an admin has shut the client portal down on the web and which modules are switched
 * off. Until the answer arrives, or if it cannot be read, everything counts as open: the API
 * refuses what is closed either way, and a failed check must never lock clients out.
 */
export function useAppAccess() {
  const { data, isFetched } = useQuery<AppAvailability>({
    queryKey: APP_ACCESS_KEY,
    queryFn: appAccessApi.get,
    staleTime: 30_000,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });

  // Hash set: O(1) per module check.
  const disabled = useMemo(() => new Set(data?.disabledModules ?? []), [data]);
  const isModuleOn = useCallback((module: ClientModuleKey) => !disabled.has(module), [disabled]);

  return {
    /** True once the first answer (or failure) is in, so prefetches skip modules that are off. */
    isKnown: isFetched,
    available: data?.available ?? true,
    notice: data?.notice ?? null,
    isModuleOn,
  };
}

/**
 * A request refused by an admin switch updates the portal at once instead of waiting for the
 * next check: a shut-down portal shows its notice, and a module switched off leaves the menu.
 */
export function useAppAccessEvents() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const offApp = onApiErrorCode('APP_UNAVAILABLE', (error) => {
      const notice = error.details?.notice;
      queryClient.setQueryData<AppAvailability>(APP_ACCESS_KEY, {
        available: false,
        notice: typeof notice === 'string' ? notice : null,
        disabledModules: [],
      });
    });
    const offModule = onApiErrorCode('MODULE_DISABLED', () => {
      void queryClient.invalidateQueries({ queryKey: APP_ACCESS_KEY });
    });
    return () => {
      offApp();
      offModule();
    };
  }, [queryClient]);
}
