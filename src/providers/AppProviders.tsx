'use client';

import type { ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { UIProvider } from '@/contexts/UIContext';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { QueryProvider } from '@/providers/QueryProvider';
import { I18nProvider } from '@/i18n/I18nProvider';
import ProcessingOverlay from '@/components/ProcessingOverlay';

interface AppProvidersProps {
  children: ReactNode;
}

const AppProviders = ({ children }: AppProvidersProps) => {
  return (
    <QueryProvider>
      <I18nProvider>
        <UIProvider>
          <AuthProvider>
            <TooltipProvider>
              {children}
              <Toaster />
              <ProcessingOverlay />
            </TooltipProvider>
          </AuthProvider>
        </UIProvider>
      </I18nProvider>
    </QueryProvider>
  );
};

export default AppProviders;
