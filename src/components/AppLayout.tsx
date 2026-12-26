'use client';

import { type ReactNode, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import AppSidebar from '@/components/AppSidebar';
import AppHeader from '@/components/AppHeader';
import ForcePasswordChangeGate from '@/components/ForcePasswordChangeGate';
import TwoFactorReminderBanner from '@/components/two-factor/TwoFactorReminderBanner';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n/I18nProvider';
import {
  getPortalDashboard,
  getPortalActivities,
  getPortalContracts,
  getPortalConversations,
  getPortalFiles,
  getPortalInvoices,
  getPortalJobs,
  getPortalMessages,
  getPortalProfile,
  getPortalTwoFactorStatus,
  getServiceProviders,
} from '@/lib/api/portal-api';
import {
  connectClientMessagesSocket,
  disconnectClientMessagesSocket,
} from '@/lib/realtime/client-messages-socket';
import { useMessageAlerts } from '@/lib/realtime/useMessageAlerts';
import { queryKeys } from '@/lib/server-state/query-keys';

interface AppLayoutProps {
  children: ReactNode;
}

const AppLayout = ({ children }: AppLayoutProps) => {
  const { auth, isHydrated } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  useMessageAlerts(isHydrated && auth.isLoggedIn);

  useEffect(() => {
    if (!isHydrated) return;
    if (!auth.isLoggedIn) {
      // Keep the query too, so links such as /jobs?review=… reopen after signing in.
      const target = `${pathname || '/dashboard'}${window.location.search}`;
      router.replace(`/login?next=${encodeURIComponent(target)}`);
    }
  }, [auth.isLoggedIn, isHydrated, pathname, router]);

  useEffect(() => {
    if (!isHydrated || !auth.isLoggedIn) return;

    queryClient.prefetchQuery({ queryKey: queryKeys.dashboard, queryFn: getPortalDashboard });
    queryClient.prefetchQuery({ queryKey: queryKeys.invoices, queryFn: () => getPortalInvoices() });
    queryClient.prefetchQuery({ queryKey: queryKeys.files, queryFn: getPortalFiles });
    queryClient.prefetchQuery({ queryKey: queryKeys.contracts, queryFn: getPortalContracts });
    queryClient.prefetchQuery({ queryKey: queryKeys.jobs, queryFn: () => getPortalJobs() });
    queryClient.prefetchQuery({
      queryKey: queryKeys.conversations,
      queryFn: getPortalConversations,
    });
    queryClient.prefetchQuery({ queryKey: queryKeys.messages, queryFn: getPortalMessages });
    queryClient.prefetchQuery({ queryKey: queryKeys.providers, queryFn: getServiceProviders });
    queryClient.prefetchQuery({ queryKey: queryKeys.activities, queryFn: getPortalActivities });
    queryClient.prefetchQuery({ queryKey: queryKeys.twoFactor, queryFn: getPortalTwoFactorStatus });
    queryClient.prefetchQuery({ queryKey: queryKeys.profile, queryFn: getPortalProfile });
  }, [auth.isLoggedIn, isHydrated, queryClient]);

  useEffect(() => {
    if (!isHydrated) return;

    if (!auth.isLoggedIn) {
      disconnectClientMessagesSocket();
      return;
    }

    void connectClientMessagesSocket();
  }, [auth.isLoggedIn, isHydrated]);

  // The account's saved language wins over this device's last one
  const { setLanguage } = useI18n();
  const { data: profile } = useQuery({
    queryKey: queryKeys.profile,
    queryFn: getPortalProfile,
    enabled: isHydrated && auth.isLoggedIn,
    staleTime: 5 * 60 * 1000,
  });
  const accountLanguage = profile?.language;
  useEffect(() => {
    if (accountLanguage) setLanguage(accountLanguage);
  }, [accountLanguage, setLanguage]);

  if (!isHydrated) {
    return <div className='min-h-screen bg-background' />;
  }

  if (!auth.isLoggedIn) {
    return null;
  }

  return (
    <div className='min-h-screen bg-background'>
      <AppSidebar />
      <div className='lg:ms-60'>
        <div className='pt-14 lg:pt-0'>
          <AppHeader />
          <main>
            <div className='container mx-auto p-3 sm:p-4 lg:p-6 2xl:p-8'>
              <TwoFactorReminderBanner />
              {children}
            </div>
          </main>
        </div>
      </div>
      <ForcePasswordChangeGate open={auth.mustChangePassword} userEmail={auth.userEmail} />
    </div>
  );
};

export default AppLayout;
