'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useI18n } from '@/i18n/I18nProvider';
import type { ClientNotification } from '@/lib/api/client-api';
import {
  useMarkAllPortalNotificationsReadMutation,
  useMarkPortalNotificationReadMutation,
  usePortalNotificationsQuery,
} from '@/lib/server-state/hooks';

/** Where a notification leads when the client opens it. */
const hrefFor = (notification: ClientNotification): string | null =>
  notification.type === 'review_request' && notification.jobId
    ? `/jobs?review=${encodeURIComponent(notification.jobId)}`
    : null;

/** The portal's notification list: review requests for finished, paid jobs. */
const NotificationsBell = () => {
  const { t, language } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data } = usePortalNotificationsQuery();
  const markRead = useMarkPortalNotificationReadMutation();
  const markAllRead = useMarkAllPortalNotificationsReadMutation();
  const items = data?.items ?? [];
  const unread = data?.unreadCount ?? 0;

  const openNotification = (notification: ClientNotification) => {
    if (!notification.read) markRead.mutate(notification.id);
    const href = hrefFor(notification);
    setOpen(false);
    if (href) router.push(href);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          className='relative h-9 w-9'
          aria-label={t('notifications.title')}
        >
          <Bell className='h-5 w-5' />
          {unread > 0 && (
            <span className='absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground'>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 p-0'>
        <div className='flex items-center justify-between border-b border-border px-4 py-3'>
          <p className='text-sm font-semibold'>{t('notifications.title')}</p>
          {unread > 0 && (
            <button
              type='button'
              className='text-xs font-medium text-primary hover:underline'
              onClick={() => markAllRead.mutate()}
            >
              {t('notifications.markAllRead')}
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <p className='px-4 py-6 text-center text-sm text-muted-foreground'>
            {t('notifications.empty')}
          </p>
        ) : (
          <ul className='max-h-80 overflow-y-auto'>
            {items.map((notification) => (
              <li key={notification.id}>
                <button
                  type='button'
                  onClick={() => openNotification(notification)}
                  className={`flex w-full gap-3 px-4 py-3 text-start transition-colors hover:bg-muted ${
                    notification.read ? '' : 'bg-primary/5'
                  }`}
                >
                  <Star className='mt-0.5 h-4 w-4 shrink-0 text-amber-500' />
                  <span className='min-w-0 flex-1'>
                    <span className='block text-sm font-medium'>
                      {notification.resolved
                        ? t('notifications.reviewThanks', { job: notification.jobTitle ?? '' })
                        : t('notifications.reviewRequest', { job: notification.jobTitle ?? '' })}
                    </span>
                    {notification.createdAt && (
                      <span className='block text-xs text-muted-foreground'>
                        {new Date(notification.createdAt).toLocaleDateString(language)}
                      </span>
                    )}
                  </span>
                  {!notification.read && (
                    <span className='mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary' />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
};

export default NotificationsBell;
