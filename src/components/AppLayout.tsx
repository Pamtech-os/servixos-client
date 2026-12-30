'use client';

import { type ReactNode, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import AppSidebar from '@/components/AppSidebar';
import AppHeader from '@/components/AppHeader';
import PortalLoadingScreen, { forgetSwitch } from '@/components/PortalLoadingScreen';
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
import type { ClientModuleKey } from '@/lib/api/client-api';
import { useAppAccess } from '@/hooks/useAppAccess';
import AppUnavailable from '@/components/app-access/AppUnavailable';
import ModuleUnavailable from '@/components/app-access/ModuleUnavailable';

/** The module each page belongs to, so a page an admin switched off says so. */
const ROUTE_MODULES: ReadonlyArray<readonly [string, ClientModuleKey]> = [
  ['/jobs', 'jobs'],
  ['/invoices', 'invoices'],
  ['/contracts', 'contracts'],
  ['/messages', 'messaging'],
  ['/files', 'files'],
];

const moduleForRoute = (pathname: string): ClientModuleKey | null =>
  ROUTE_MODULES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))?.[1] ??
  null;

interface AppLayoutProps {
  children: ReactNode;
}

const AppLayout = ({ children }: AppLayoutProps) => {
  const { auth, isHydrated } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  const appAccess = useAppAccess();
  const { isModuleOn } = appAccess;
  const messagingOn = isModuleOn('messaging');
  const routeModule = moduleForRoute(pathname ?? '');
  const isModuleOff = !!routeModule && !isModuleOn(routeModule);

  useMessageAlerts(isHydrated && auth.isLoggedIn && messagingOn);

  // The business switch that reloaded the portal is over once the session is back.
  useEffect(() => {
    if (isHydrated) forgetSwitch();
  }, [isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!auth.isLoggedIn) {
      // Keep the query too, so links such as /jobs?review=… reopen after signing in.
      const target = `${pathname || '/dashboard'}${window.location.search}`;
      router.replace(`/login?next=${encodeURIComponent(target)}`);
    }
  }, [auth.isLoggedIn, isHydrated, pathname, router]);

  // Waits for the module switches, so nothing an admin switched off is requested.
  useEffect(() => {
    if (!isHydrated || !auth.isLoggedIn || !appAccess.isKnown || !appAccess.available) return;

    queryClient.prefetchQuery({ queryKey: queryKeys.dashboard, queryFn: getPortalDashboard });
    if (isModuleOn('invoices')) {
      queryClient.prefetchQuery({ queryKey: queryKeys.invoices, queryFn: () => getPortalInvoices() });
    }
    if (isModuleOn('files')) {
      queryClient.prefetchQuery({ queryKey: queryKeys.files, queryFn: getPortalFiles });
    }
    if (isModuleOn('contracts')) {
      queryClient.prefetchQuery({ queryKey: queryKeys.contracts, queryFn: getPortalContracts });
    }
    if (isModuleOn('jobs')) {
      queryClient.prefetchQuery({ queryKey: queryKeys.jobs, queryFn: () => getPortalJobs() });
    }
    if (isModuleOn('messaging')) {
      queryClient.prefetchQuery({
        queryKey: queryKeys.conversations,
        queryFn: getPortalConversations,
      });
      queryClient.prefetchQuery({ queryKey: queryKeys.messages, queryFn: getPortalMessages });
    }
    queryClient.prefetchQuery({ queryKey: queryKeys.providers, queryFn: getServiceProviders });
    if (isModuleOn('activity')) {
      queryClient.prefetchQuery({ queryKey: queryKeys.activities, queryFn: getPortalActivities });
    }
    queryClient.prefetchQuery({ queryKey: queryKeys.twoFactor, queryFn: getPortalTwoFactorStatus });
    queryClient.prefetchQuery({ queryKey: queryKeys.profile, queryFn: getPortalProfile });
  }, [
    auth.isLoggedIn,
    isHydrated,
    queryClient,
    appAccess.isKnown,
    appAccess.available,
    isModuleOn,
  ]);

  useEffect(() => {
    if (!isHydrated) return;

    // Live chat closes with the messaging module or the whole portal.
    if (!auth.isLoggedIn || !messagingOn || !appAccess.available) {
      disconnectClientMessagesSocket();
      return;
    }

    void connectClientMessagesSocket();
  }, [auth.isLoggedIn, isHydrated, messagingOn, appAccess.available]);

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

  // An admin shut the portal down: nothing else is reachable, and nobody is signed out.
  if (!appAccess.available) {
    return <AppUnavailable notice={appAccess.notice} />;
  }

  if (!isHydrated) {
    return <PortalLoadingScreen />;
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
              {isModuleOff ? <ModuleUnavailable /> : children}
            </div>
          </main>
        </div>
      </div>
      <ForcePasswordChangeGate open={auth.mustChangePassword} userEmail={auth.userEmail} />
    </div>
  );
};

export default AppLayout;
