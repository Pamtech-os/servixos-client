'use client';

import type { ReactNode } from 'react';
import type { ClientModuleKey } from '@/lib/api/client-api';
import { useAppAccess } from '@/hooks/useAppAccess';
import AppUnavailable from '@/components/app-access/AppUnavailable';
import ModuleUnavailable from '@/components/app-access/ModuleUnavailable';

interface AppAvailabilityGateProps {
  children: ReactNode;
  /** Also refuse the page while this module is switched off. */
  module?: ClientModuleKey;
}

/** Pages outside the signed-in layout (sign-in, paying an invoice) closed by an admin switch. */
export default function AppAvailabilityGate({ children, module }: AppAvailabilityGateProps) {
  const { available, notice, isModuleOn } = useAppAccess();
  if (!available) return <AppUnavailable notice={notice} />;
  if (module && !isModuleOn(module)) {
    return (
      <main className='flex min-h-dvh items-center justify-center bg-background p-6'>
        <ModuleUnavailable showBack={false} />
      </main>
    );
  }
  return children;
}
