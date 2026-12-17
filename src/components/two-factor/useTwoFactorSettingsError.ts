'use client';

import { useT } from '@/i18n/I18nProvider';
import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { queryKeys } from '@/lib/server-state/query-keys';
import { classifyTwoFactorError, type TwoFactorErrorInfo } from '@/lib/two-factor';

/**
 * Handles the settings-route errors that act beyond the dialog (stale status, deactivated account).
 * Returns the classified error for inline display, or null when it was fully handled here.
 * Settings routes report bad input as 400, so nothing here ever signs out on a wrong password or code.
 */
export const useTwoFactorSettingsError = (onClose: () => void) => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { logout } = useAuth();
  const t = useT();

  return useCallback(
    (error: unknown): TwoFactorErrorInfo | null => {
      const info = classifyTwoFactorError(error, t);

      if (info.kind === 'refresh_status') {
        toast.info(info.message);
        void queryClient.invalidateQueries({ queryKey: queryKeys.twoFactor });
        onClose();
        return null;
      }

      if (info.kind === 'account_not_found') {
        toast.error(info.message);
        void logout().then(() => router.replace('/login'));
        return null;
      }

      return info;
    },
    [logout, onClose, queryClient, router, t]
  );
};
