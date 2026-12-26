'use client';

import { useT } from '@/i18n/I18nProvider';
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { PortalConversation } from '@/lib/api/portal-api';
import { queryKeys } from '@/lib/server-state/query-keys';
import { showBrowserNotification } from '@/lib/browser-notifications';
import {
  connectClientMessagesSocket,
  type ClientMessagesConversationUpdatedPayload,
  type ClientMessagesSocket,
} from '@/lib/realtime/client-messages-socket';

const MESSAGES_HREF = '/messages';
const PREVIEW_MAX_LENGTH = 80;

const truncate = (value: string) =>
  value.length > PREVIEW_MAX_LENGTH ? `${value.slice(0, PREVIEW_MAX_LENGTH - 1)}…` : value;

/**
 * Portal-wide listener that keeps conversation unread counts live on every page
 * and toasts when a service provider sends a new message.
 *
 * `conversation_updated` is used rather than `new_message` because the server
 * sends it to the client's personal room, which every socket joins on connect;
 * `new_message` only reaches sockets that have opened that conversation.
 */
export const useMessageAlerts = (enabled: boolean) => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  // Read through a ref so a language change doesn't reconnect the socket.
  const t = useT();
  const tRef = useRef(t);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    if (!enabled) return;

    let isActive = true;
    let cleanup = () => undefined;

    const handleConversationUpdated = (payload: ClientMessagesConversationUpdatedPayload) => {
      const cached = queryClient.getQueryData<PortalConversation[]>(queryKeys.conversations);
      const previous = cached?.find((conversation) => conversation.id === payload.id);

      if (!previous) {
        // First message in a brand-new conversation: refetch so it appears with its badge.
        queryClient.invalidateQueries({ queryKey: queryKeys.conversations }).catch(() => undefined);
        return;
      }

      const lastMessageAt = payload.lastMessageAt ? new Date(payload.lastMessageAt) : null;
      queryClient.setQueryData<PortalConversation[]>(queryKeys.conversations, (rows = []) =>
        rows.map((row) =>
          row.id === payload.id
            ? {
                ...row,
                lastMessageContent: payload.lastMessageContent,
                lastMessageAt:
                  lastMessageAt && !Number.isNaN(lastMessageAt.getTime()) ? lastMessageAt : row.lastMessageAt,
                clientUnreadCount: payload.clientUnreadCount,
              }
            : row
        )
      );

      const receivedNewMessage = payload.clientUnreadCount > previous.clientUnreadCount;
      if (!receivedNewMessage) return;

      // Only while the tab is in the background; nothing shows when it is in front.
      showBrowserNotification({
        title: tRef.current('misc.newMessageFrom', { name: previous.businessName }),
        body: payload.lastMessageContent ? truncate(payload.lastMessageContent) : '',
        tag: `new-message:${payload.id}`,
        onClick: () => router.push(MESSAGES_HREF),
      });

      const isOnMessagesPage = pathnameRef.current?.startsWith(MESSAGES_HREF) ?? false;
      if (isOnMessagesPage) return;

      // Keep the thread cache fresh so the message is there when the client opens it.
      queryClient.invalidateQueries({ queryKey: queryKeys.messages }).catch(() => undefined);

      toast(tRef.current('misc.newMessageFrom', { name: previous.businessName }), {
        id: `new-message:${payload.id}`,
        description: payload.lastMessageContent ? truncate(payload.lastMessageContent) : undefined,
        action: { label: tRef.current('misc.view'), onClick: () => router.push(MESSAGES_HREF) },
      });
    };

    // Messages sent while disconnected never arrive as events, so resync on (re)connect.
    const handleConnect = () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.conversations }).catch(() => undefined);
    };

    const bind = (socket: ClientMessagesSocket) => {
      socket.on('conversation_updated', handleConversationUpdated);
      socket.io.on('reconnect', handleConnect);
      cleanup = () => {
        socket.off('conversation_updated', handleConversationUpdated);
        socket.io.off('reconnect', handleConnect);
      };
    };

    void connectClientMessagesSocket().then((socket) => {
      if (socket && isActive) bind(socket);
    });

    return () => {
      isActive = false;
      cleanup();
    };
  }, [enabled, queryClient, router]);
};

