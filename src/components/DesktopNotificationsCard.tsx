'use client';

import { useSyncExternalStore } from 'react';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useT } from '@/i18n/I18nProvider';
import {
  disableBrowserNotifications,
  enableBrowserNotifications,
  getBrowserNotificationPermission,
  getBrowserNotificationsEnabled,
  subscribeBrowserNotifications,
} from '@/lib/browser-notifications';

/** Per-device switch for system notifications about new messages while the portal is in the background. */
const DesktopNotificationsCard = () => {
  const t = useT();
  const enabled = useSyncExternalStore(
    subscribeBrowserNotifications,
    getBrowserNotificationsEnabled,
    () => false
  );
  const permission = useSyncExternalStore(
    subscribeBrowserNotifications,
    getBrowserNotificationPermission,
    () => 'default' as const
  );
  if (permission === 'unsupported') return null;

  const toggle = () => {
    if (enabled) {
      disableBrowserNotifications();
      return;
    }
    void enableBrowserNotifications().then((granted) => {
      if (!granted) toast.error(t('desktopNotifications.blocked'));
    });
  };

  return (
    <Card className='border border-border'>
      <CardContent className='flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6'>
        <div className='space-y-1'>
          <div className='flex items-center gap-2'>
            <Bell className='h-4 w-4 text-primary' />
            <h2 className='text-base font-semibold'>{t('desktopNotifications.title')}</h2>
          </div>
          <p className='text-sm text-muted-foreground'>
            {permission === 'denied'
              ? t('desktopNotifications.blocked')
              : t('desktopNotifications.description')}
          </p>
        </div>
        <Button
          variant={enabled ? 'outline' : 'default'}
          size='sm'
          onClick={toggle}
          disabled={permission === 'denied'}
        >
          {enabled ? t('desktopNotifications.turnOff') : t('desktopNotifications.turnOn')}
        </Button>
      </CardContent>
    </Card>
  );
};

export default DesktopNotificationsCard;
