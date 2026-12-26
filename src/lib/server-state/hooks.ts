'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/I18nProvider';
import type { Language } from '@/i18n/languages';
import {
  disablePortalTwoFactor,
  enablePortalTwoFactor,
  getPortalDashboard,
  getPortalTwoFactorStatus,
  regeneratePortalRecoveryCodes,
  startPortalTwoFactorSetup,
  getPortalActivities,
  getPortalContracts,
  getPortalConversations,
  getPortalFiles,
  getPortalInvoice,
  getPortalInvoices,
  getPortalJob,
  getPortalJobs,
  getPortalJobReview,
  getPortalMessages,
  getPortalProfile,
  confirmPortalEmailChange,
  requestPortalEmailChange,
  getServiceProviders,
  submitPortalJobReview,
  updatePortalProfile,
  updatePortalLanguage,
  type ClientInvoiceFilter,
  type ClientJobFilter,
  getPortalNotifications,
  getPortalPendingReviews,
  markAllPortalNotificationsRead,
  markPortalNotificationRead,
} from '@/lib/api/portal-api';
import type { PortalProfile } from '@/lib/api/portal-api';
import { queryKeys } from '@/lib/server-state/query-keys';

const STALE_TIME = 1000 * 60 * 5;
// Invoices and dashboard totals change when the business acts, so refetch them sooner.
const INVOICES_STALE_TIME = 1000 * 30;

export const usePortalDashboardQuery = () =>
  useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: getPortalDashboard,
    staleTime: INVOICES_STALE_TIME,
    refetchOnWindowFocus: true,
  });

export const usePortalInvoicesQuery = (filter?: ClientInvoiceFilter) => {
  // Normalize so an all-undefined filter hits the same cache slot as no filter,
  // allowing AppLayout's prefetch (base key) to be reused on initial load.
  const activeFilter =
    filter && Object.values(filter).some((v) => v !== undefined) ? filter : undefined;

  return useQuery({
    queryKey: activeFilter ? ([...queryKeys.invoices, activeFilter] as const) : queryKeys.invoices,
    queryFn: () => getPortalInvoices(activeFilter),
    // New invoices and payments arrive from the business side; the API clears its cache then.
    staleTime: INVOICES_STALE_TIME,
    refetchOnWindowFocus: true,
  });
};

export const usePortalInvoiceQuery = (invoiceId: string) =>
  useQuery({
    queryKey: queryKeys.invoiceDetail(invoiceId),
    queryFn: () => getPortalInvoice(invoiceId),
    // The balance changes when a payment lands; the API clears its own cache then.
    staleTime: 0,
    enabled: !!invoiceId,
  });

export const usePortalFilesQuery = () =>
  useQuery({
    queryKey: queryKeys.files,
    queryFn: getPortalFiles,
    staleTime: STALE_TIME,
  });

export const usePortalContractsQuery = () =>
  useQuery({
    queryKey: queryKeys.contracts,
    queryFn: getPortalContracts,
    staleTime: STALE_TIME,
  });

export const usePortalConversationsQuery = () =>
  useQuery({
    queryKey: queryKeys.conversations,
    queryFn: getPortalConversations,
    staleTime: STALE_TIME,
  });

// Fallback for when the socket is down; live updates arrive via conversation_updated.
const UNREAD_POLL_INTERVAL_MS = 1000 * 60;

/** Total unread provider messages across all conversations, for nav badges. */
export const usePortalUnreadMessagesCount = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.conversations,
    queryFn: getPortalConversations,
    staleTime: STALE_TIME,
    refetchInterval: UNREAD_POLL_INTERVAL_MS,
    enabled,
    select: (conversations) =>
      conversations.reduce(
        (total, conversation) => total + (conversation.clientUnreadCount || 0),
        0
      ),
  }).data ?? 0;

export const usePortalMessagesQuery = () =>
  useQuery({
    queryKey: queryKeys.messages,
    queryFn: getPortalMessages,
    staleTime: STALE_TIME,
  });

export const useServiceProvidersQuery = () =>
  useQuery({
    queryKey: queryKeys.providers,
    queryFn: getServiceProviders,
    staleTime: STALE_TIME,
  });

export const usePortalActivitiesQuery = () =>
  useQuery({
    queryKey: queryKeys.activities,
    queryFn: getPortalActivities,
    staleTime: STALE_TIME,
  });

export const usePortalJobsQuery = (filter?: ClientJobFilter) => {
  // Normalize so an all-undefined filter hits the same cache slot as no filter,
  // allowing AppLayout's prefetch (base key) to be reused on initial load.
  const activeFilter =
    filter && Object.values(filter).some((v) => v !== undefined) ? filter : undefined;

  return useQuery({
    queryKey: activeFilter ? ([...queryKeys.jobs, activeFilter] as const) : queryKeys.jobs,
    queryFn: () => getPortalJobs(activeFilter),
    staleTime: STALE_TIME,
  });
};

export const usePortalJobQuery = (jobId: string | null) =>
  useQuery({
    queryKey: queryKeys.jobDetail(jobId ?? ''),
    queryFn: () => getPortalJob(jobId!),
    staleTime: STALE_TIME,
    enabled: !!jobId,
  });

export const usePortalJobReviewQuery = (jobId: string | null) =>
  useQuery({
    queryKey: queryKeys.jobReview(jobId ?? ''),
    queryFn: () => getPortalJobReview(jobId!),
    staleTime: STALE_TIME,
    enabled: !!jobId,
  });

export const useSubmitPortalJobReviewMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { processing: 'submitting' },
    mutationFn: ({
      jobId,
      rating,
      comment,
    }: {
      jobId: string;
      rating: 1 | 2 | 3 | 4 | 5;
      comment?: string;
    }) => submitPortalJobReview(jobId, { rating, comment }),
    onSuccess: (data, { jobId }) => {
      queryClient.setQueryData(queryKeys.jobReview(jobId), data);
      // The review answers its request: drop it from the banner and the bell.
      void queryClient.invalidateQueries({ queryKey: queryKeys.pendingReviews });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
};

// New review requests arrive from background jobs, so these poll gently.
const NOTIFICATIONS_POLL_MS = 60_000;

export const usePortalNotificationsQuery = () =>
  useQuery({
    queryKey: queryKeys.notifications,
    queryFn: getPortalNotifications,
    staleTime: STALE_TIME,
    refetchInterval: NOTIFICATIONS_POLL_MS,
  });

export const usePortalPendingReviewsQuery = () =>
  useQuery({
    queryKey: queryKeys.pendingReviews,
    queryFn: getPortalPendingReviews,
    staleTime: STALE_TIME,
    refetchInterval: NOTIFICATIONS_POLL_MS,
  });

export const useMarkPortalNotificationReadMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => markPortalNotificationRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
};

export const useMarkAllPortalNotificationsReadMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => markAllPortalNotificationsRead(),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
};

export const usePortalTwoFactorStatusQuery = () =>
  useQuery({
    queryKey: queryKeys.twoFactor,
    queryFn: getPortalTwoFactorStatus,
    // Status changes only through this screen's mutations, which invalidate it.
    staleTime: STALE_TIME,
  });

export const useStartTwoFactorSetupMutation = () =>
  useMutation({ mutationFn: startPortalTwoFactorSetup });

const useTwoFactorStatusInvalidator = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.twoFactor });
};

export const useEnableTwoFactorMutation = () => {
  const invalidate = useTwoFactorStatusInvalidator();
  return useMutation({ mutationFn: enablePortalTwoFactor, onSuccess: invalidate });
};

export const useDisableTwoFactorMutation = () => {
  const invalidate = useTwoFactorStatusInvalidator();
  return useMutation({ mutationFn: disablePortalTwoFactor, onSuccess: invalidate });
};

export const useRegenerateRecoveryCodesMutation = () => {
  const invalidate = useTwoFactorStatusInvalidator();
  return useMutation({ mutationFn: regeneratePortalRecoveryCodes, onSuccess: invalidate });
};

export const usePortalProfileQuery = () =>
  useQuery({
    queryKey: queryKeys.profile,
    queryFn: getPortalProfile,
    staleTime: STALE_TIME,
  });

export const useUpdatePortalProfileMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updatePortalProfile,
    // The PATCH response is the full profile, so no refetch is needed.
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.profile, profile),
  });
};

/**
 * Switches the portal to `language` straight away, then saves it on the
 * account so it follows the client to other devices. Switches back if the save fails.
 */
export const useChangeLanguageMutation = () => {
  const queryClient = useQueryClient();
  const { language: current, setLanguage, t } = useI18n();
  return useMutation({
    mutationFn: updatePortalLanguage,
    onMutate: (language: Language) => {
      setLanguage(language);
      return { previous: current };
    },
    onError: (_err, _language, context) => {
      if (context) setLanguage(context.previous);
      toast.error(t('language.failed'));
    },
    onSuccess: ({ language }) =>
      queryClient.setQueryData<PortalProfile>(queryKeys.profile, (profile) =>
        profile ? { ...profile, language } : profile
      ),
  });
};

export const useRequestEmailChangeMutation = () =>
  useMutation({ mutationFn: requestPortalEmailChange });

// No cache update on success: the change revokes this session, so the caller signs out.
export const useConfirmEmailChangeMutation = () =>
  useMutation({ mutationFn: confirmPortalEmailChange });
