'use client';

import { memo, useState } from 'react';
import { Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import NotificationsBell from '@/components/NotificationsBell';
import PortalLoadingScreen, {
  forgetSwitch,
  rememberSwitch,
} from '@/components/PortalLoadingScreen';
import { useT } from '@/i18n/I18nProvider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** Lets a client of several businesses move between them; hidden for a single business. */
const BusinessSwitcher = () => {
  const { auth, switchBusiness } = useAuth();
  const t = useT();
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);

  if (auth.businesses.length < 2) return null;

  const handleChange = async (businessId: string) => {
    if (businessId === auth.businessId) return;
    const name = auth.businesses.find((business) => business.id === businessId)?.name ?? '';
    // Shown at once and kept by the reloaded page, so the switch never shows a blank screen.
    setSwitchingTo(name);
    rememberSwitch(name);
    try {
      await switchBusiness(businessId);
    } catch {
      forgetSwitch();
      toast.error(t('header.switchFailed'));
      setSwitchingTo(null);
    }
  };

  return (
    <>
      {switchingTo !== null && <PortalLoadingScreen businessName={switchingTo} overlay />}
      <Select
        value={auth.businessId}
        onValueChange={(value) => void handleChange(value)}
        disabled={switchingTo !== null}
      >
        <SelectTrigger
          className='h-9 w-auto max-w-[12rem] gap-2 sm:max-w-[16rem]'
          aria-label={t('header.switchBusiness')}
        >
          <Building2 className='h-4 w-4 shrink-0 text-muted-foreground' />
          <span className='truncate'>
            <SelectValue placeholder={t('header.switchBusiness')} />
          </span>
        </SelectTrigger>
        <SelectContent>
          {auth.businesses.map((business) => (
            <SelectItem key={business.id} value={business.id}>
              {business.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
};

const AppHeader = () => {
  const { auth } = useAuth();
  const t = useT();
  const initials = auth.userName
    ? auth.userName
        .split(' ')
        .map((word) => word[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : auth.userEmail
      ? auth.userEmail.substring(0, 2).toUpperCase()
      : 'CL';

  return (
    <header className='sticky top-14 z-40 flex min-h-14 items-center justify-between gap-3 border-b border-border bg-card/95 px-3 py-2 backdrop-blur-sm sm:px-4 sm:py-3 lg:top-0 lg:px-6'>
      <div className='flex min-w-0 items-center gap-3'>
        {/* Small screens give the switcher the welcome's room. */}
        <span
          className={`text-sm font-medium text-muted-foreground max-[380px]:text-xs ${
            auth.businesses.length > 1 ? 'hidden sm:inline' : ''
          }`}
        >
          {t('header.welcome')}
        </span>
        <BusinessSwitcher />
      </div>
      <div className='flex min-w-0 items-center gap-2 sm:gap-3'>
        <NotificationsBell />
        <div className='hidden text-end sm:block'>
          <p className='max-w-[14rem] truncate text-sm font-semibold'>
            {auth.userName || auth.userEmail || t('common.client')}
          </p>
          <p className='text-xs text-muted-foreground'>{t('header.clientAccount')}</p>
        </div>
        <div className='flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary text-sm font-bold text-primary-foreground sm:h-10 sm:w-10'>
          {initials}
        </div>
      </div>
    </header>
  );
};

export default memo(AppHeader);
