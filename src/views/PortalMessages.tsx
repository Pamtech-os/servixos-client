'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Paperclip,
  ArrowLeft,
  MessageSquare,
  FileText,
  Download,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import ModernSpinner from '@/components/ModernSpinner';
import { useAuth } from '@/contexts/AuthContext';
import { usePortalConversationsQuery, usePortalMessagesQuery } from '@/lib/server-state/hooks';
import { queryKeys } from '@/lib/server-state/query-keys';
import {
  markConversationRead,
  type PortalConversation,
  type PortalMessage,
  type PortalMessageAttachment,
} from '@/lib/api/portal-api';
import { ApiError, clientPortalApi } from '@/lib/api/client-api';
import {
  connectClientMessagesSocket,
  getClientMessagesSocket,
  type ClientMessagesConversationUpdatedPayload,
  type ClientMessagesMessageReadPayload,
  type ClientMessagesNewMessagePayload,
  type ClientMessagesTypingPayload,
  type ClientMessagesSocket,
  type ClientMessagesErrorPayload,
  type ClientMessagesProviderStatusPayload,
} from '@/lib/realtime/client-messages-socket';
import { useIsMobile } from '@/hooks/useMobile';

const TABLET_BREAKPOINT = 1024;
const TYPING_STOP_DELAY_MS = 1200;

const formatTimestamp = (date: Date, language: string, justNow: string) => {
  const mins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return justNow;
  const relative = new Intl.RelativeTimeFormat(language, { numeric: 'always', style: 'narrow' });
  if (mins < 60) return relative.format(-mins, 'minute');
  const hours = Math.floor(mins / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  return relative.format(-Math.floor(hours / 24), 'day');
};

const parseDate = (value: string | undefined): Date | null => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getInitials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

// The file types the API accepts for message attachments.
const ATTACHMENT_ACCEPT = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
].join(',');

// Saves the file under its own name; falls back to opening it when the host blocks the fetch.
const downloadAttachment = async (attachment: PortalMessageAttachment) => {
  try {
    const response = await fetch(attachment.url);
    if (!response.ok) throw new Error(String(response.status));
    const href = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = href;
    link.download = attachment.fileName || 'attachment';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);
  } catch {
    window.open(attachment.url, '_blank', 'noopener,noreferrer');
  }
};

/** A file in a chat bubble: its name, with Open and Download. */
function AttachmentCard({
  attachment,
  mine,
}: {
  attachment: PortalMessageAttachment;
  mine: boolean;
}) {
  const { t } = useI18n();
  const isImage = attachment.mimeType?.startsWith('image/') ?? false;
  const name = attachment.fileName || t('messages.attachment');
  return (
    <div
      className={`inline-flex max-w-full flex-col gap-2 rounded-2xl border border-border bg-card p-2.5 text-start text-sm text-foreground ${
        mine ? 'rounded-ee-md' : 'rounded-es-md'
      }`}
    >
      {isImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={attachment.url} alt={name} className='max-h-48 w-auto rounded-lg object-contain' />
      )}
      <div className='flex min-w-0 items-center gap-2'>
        <FileText size={16} className='shrink-0 text-muted-foreground' />
        <span className='min-w-0 truncate font-medium' title={name}>
          {name}
        </span>
      </div>
      <div className='flex gap-2'>
        <Button asChild size='sm' variant='outline' className='h-7 gap-1 px-2 text-xs'>
          <a href={attachment.url} target='_blank' rel='noopener noreferrer'>
            <ExternalLink size={12} /> {t('messages.openFile')}
          </a>
        </Button>
        <Button
          size='sm'
          variant='outline'
          className='h-7 gap-1 px-2 text-xs'
          onClick={() => void downloadAttachment(attachment)}
        >
          <Download size={12} /> {t('messages.downloadFile')}
        </Button>
      </div>
    </div>
  );
}

const appendMessage = (messages: PortalMessage[], next: PortalMessage): PortalMessage[] => {
  if (messages.some((message) => message.id === next.id)) return messages;

  return [...messages, next].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
};

const PortalMessages = () => {
  const { t, language } = useI18n();
  const queryClient = useQueryClient();
  const { auth, switchBusiness } = useAuth();
  const { data: conversations, isPending: isConversationsPending } = usePortalConversationsQuery();
  const { data: messages, isPending: isMessagesPending } = usePortalMessagesQuery();

  const conversationRows = useMemo(() => conversations ?? [], [conversations]);
  const messageRows = useMemo(() => messages ?? [], [messages]);
  const isLoadingConversations = isConversationsPending && !conversations;
  const isLoadingMessages = isMessagesPending && !messages;

  const [input, setInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [isTablet, setIsTablet] = useState(false);
  const [isSocketReady, setIsSocketReady] = useState(false);
  // Bumped on every (re)connect so the join effect re-runs even if a quick
  // disconnect/connect pair is batched and isSocketReady never visibly flips.
  const [connectionEpoch, setConnectionEpoch] = useState(0);
  const [isProviderTyping, setIsProviderTyping] = useState(false);
  const [onlineProviders, setOnlineProviders] = useState<Set<string>>(new Set());

  const activeProviderRef = useRef<string | null>(null);
  const joinedProviderRef = useRef<string | null>(null);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasTypingStartedRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  // A new-message email links to /messages?business=<id>: open that conversation, switching
  // to the business first when the client is signed in to another of theirs.
  const handledBusinessLink = useRef(false);
  useEffect(() => {
    if (handledBusinessLink.current || !auth.businessId) return;
    handledBusinessLink.current = true;
    const params = new URLSearchParams(window.location.search);
    const linkBusinessId = params.get('business');
    if (!linkBusinessId) return;
    if (
      linkBusinessId !== auth.businessId &&
      auth.businesses.some((business) => business.id === linkBusinessId)
    ) {
      void switchBusiness(
        linkBusinessId,
        `/messages?business=${encodeURIComponent(linkBusinessId)}`
      ).catch(() => toast.error(t('header.switchFailed')));
      return;
    }
    params.delete('business');
    const qs = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    // Opened after this render, once the link has been read from the address bar.
    const timer = setTimeout(() => setActiveProvider(linkBusinessId), 0);
    return () => clearTimeout(timer);
  }, [auth.businessId, auth.businesses, switchBusiness, t]);

  const activeProviderExists = activeProvider
    ? conversationRows.some((conversation) => conversation.providerId === activeProvider)
    : false;
  const resolvedActiveProvider = activeProviderExists ? activeProvider : null;
  const activeMessages = useMemo(
    () =>
      messageRows
        .filter((message) => message.providerId === resolvedActiveProvider)
        .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime()),
    [messageRows, resolvedActiveProvider]
  );
  const activeConversation =
    conversationRows.find((conversation) => conversation.providerId === resolvedActiveProvider) ??
    null;

  const updateConversationPreview = useCallback(
    (
      providerId: string,
      update: Partial<
        Pick<PortalConversation, 'lastMessageContent' | 'lastMessageAt' | 'clientUnreadCount'>
      >
    ) => {
      let didUpdate = false;

      queryClient.setQueryData<PortalConversation[]>(queryKeys.conversations, (previous = []) => {
        const index = previous.findIndex((conversation) => conversation.providerId === providerId);
        if (index < 0) return previous;

        didUpdate = true;
        const next = [...previous];
        next[index] = {
          ...next[index],
          ...update,
        };
        return next;
      });

      if (!didUpdate) {
        queryClient.invalidateQueries({ queryKey: queryKeys.conversations }).catch(() => undefined);
      }
    },
    [queryClient]
  );

  const emitMarkRead = useCallback(
    (providerId: string) => {
      const socket = getClientMessagesSocket();
      if (socket?.connected) {
        socket.emit('mark_read', { providerId });
      }

      updateConversationPreview(providerId, { clientUnreadCount: 0 });
      void markConversationRead(providerId).catch(() => undefined);
    },
    [updateConversationPreview]
  );

  const stopTyping = useCallback((providerIdOverride?: string) => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }

    const providerId = providerIdOverride ?? activeProviderRef.current;
    if (!providerId || !hasTypingStartedRef.current) return;

    const socket = getClientMessagesSocket();
    if (socket?.connected) {
      socket.emit('typing_stop', { providerId });
    }

    hasTypingStartedRef.current = false;
  }, []);

  const scheduleTypingStop = useCallback(() => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
    }

    typingStopTimerRef.current = setTimeout(() => {
      stopTyping();
    }, TYPING_STOP_DELAY_MS);
  }, [stopTyping]);

  const handleSocketNewMessage = useCallback(
    (payload: ClientMessagesNewMessagePayload) => {
      const rawId = payload.providerId ?? payload.businessId;

      // If the raw ID from the payload doesn't map to a known conversation (e.g. the
      // server sent a businessId that differs from serviceProvider.id), look it up in
      // the cache so we always store the message under the correct providerId.
      const resolveProviderId = (): string | null => {
        const cached = queryClient.getQueryData<PortalConversation[]>(queryKeys.conversations);

        if (rawId) {
          const byProviderId = cached?.find((c) => c.providerId === rawId);
          if (byProviderId) return byProviderId.providerId;

          // businessId might equal conversation.id rather than providerId
          const byConvId = cached?.find((c) => c.id === rawId);
          if (byConvId) return byConvId.providerId;
        }

        return activeProviderRef.current;
      };

      const providerId = resolveProviderId();
      if (!providerId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.messages }).catch(() => undefined);
        queryClient.invalidateQueries({ queryKey: queryKeys.conversations }).catch(() => undefined);
        return;
      }

      const timestamp = parseDate(payload.createdAt) ?? new Date();
      const newMessage: PortalMessage = {
        id: payload.id,
        sender: payload.sender,
        senderName: payload.senderName,
        content: payload.content ?? '',
        attachments: payload.attachments ?? [],
        timestamp,
        providerId,
      };

      queryClient.setQueryData<PortalMessage[]>(queryKeys.messages, (previous = []) =>
        appendMessage(previous, newMessage)
      );

      // Fallback refetch: covers cases where the direct setQueryData doesn't trigger
      // a re-render (e.g. socket callbacks running outside React's flush cycle) or
      // where the server emits conversation_updated without new_message.
      queryClient.invalidateQueries({ queryKey: queryKeys.messages }).catch(() => undefined);

      const shouldMarkRead =
        payload.sender === 'business' &&
        providerId === activeProviderRef.current &&
        document.hasFocus();
      const nextUnreadCount = shouldMarkRead ? 0 : undefined;

      updateConversationPreview(providerId, {
        lastMessageContent: newMessage.content,
        lastMessageAt: timestamp,
        ...(typeof nextUnreadCount === 'number' ? { clientUnreadCount: nextUnreadCount } : {}),
      });

      if (shouldMarkRead) {
        emitMarkRead(providerId);
      }
    },
    [emitMarkRead, queryClient, updateConversationPreview]
  );

  const handleSocketMessageRead = useCallback(
    (payload: ClientMessagesMessageReadPayload) => {
      updateConversationPreview(payload.providerId, { clientUnreadCount: 0 });
    },
    [updateConversationPreview]
  );

  const handleSocketConversationUpdated = useCallback(
    (payload: ClientMessagesConversationUpdatedPayload) => {
      const nextLastMessageAt = parseDate(payload.lastMessageAt);
      let didUpdate = false;

      queryClient.setQueryData<PortalConversation[]>(queryKeys.conversations, (previous = []) => {
        const index = previous.findIndex((conversation) => conversation.id === payload.id);
        if (index < 0) return previous;

        didUpdate = true;
        const next = [...previous];
        next[index] = {
          ...next[index],
          lastMessageContent: payload.lastMessageContent,
          lastMessageAt: nextLastMessageAt,
          clientUnreadCount: payload.clientUnreadCount,
        };
        return next;
      });

      if (!didUpdate) {
        queryClient.invalidateQueries({ queryKey: queryKeys.conversations }).catch(() => undefined);
      }

      // Always sync the message thread — the server may emit conversation_updated
      // without a corresponding new_message event.
      queryClient.invalidateQueries({ queryKey: queryKeys.messages }).catch(() => undefined);
    },
    [queryClient]
  );

  const handleSocketTyping = useCallback(
    (payload: ClientMessagesTypingPayload) => {
      if (payload.clientId && payload.clientId === auth.clientId) return;

      const providerId = payload.providerId ?? payload.businessId ?? activeProviderRef.current;
      if (!providerId || providerId !== activeProviderRef.current) return;
      setIsProviderTyping(Boolean(payload.isTyping));
    },
    [auth.clientId]
  );

  const handleSocketProviderStatus = useCallback((payload: ClientMessagesProviderStatusPayload) => {
    setOnlineProviders((prev) => {
      const next = new Set(prev);
      if (payload.isOnline) {
        next.add(payload.providerId);
      } else {
        next.delete(payload.providerId);
      }
      return next;
    });
  }, []);

  const handleSocketError = useCallback((payload: ClientMessagesErrorPayload) => {
    const message = payload.message?.trim();
    if (!message) return;
    toast.error(message);
  }, []);

  useEffect(() => {
    activeProviderRef.current = resolvedActiveProvider;
  }, [resolvedActiveProvider]);

  useEffect(() => {
    let isMounted = true;
    let cleanup = () => undefined;

    const bindSocketListeners = (socket: ClientMessagesSocket) => {
      // A new connection starts with no rooms server-side, so forget the
      // previously joined conversation and let the join effect re-join it.
      const handleConnect = () => {
        joinedProviderRef.current = null;
        setIsSocketReady(true);
        setConnectionEpoch((epoch) => epoch + 1);
      };
      const handleDisconnect = () => {
        joinedProviderRef.current = null;
        setIsSocketReady(false);
      };

      socket.on('connect', handleConnect);
      socket.on('disconnect', handleDisconnect);
      socket.on('new_message', handleSocketNewMessage);
      socket.on('message_read', handleSocketMessageRead);
      socket.on('conversation_updated', handleSocketConversationUpdated);
      socket.on('typing', handleSocketTyping);
      socket.on('provider_status', handleSocketProviderStatus);
      socket.on('error', handleSocketError);
      setIsSocketReady(socket.connected);

      cleanup = () => {
        socket.off('connect', handleConnect);
        socket.off('disconnect', handleDisconnect);
        socket.off('new_message', handleSocketNewMessage);
        socket.off('message_read', handleSocketMessageRead);
        socket.off('conversation_updated', handleSocketConversationUpdated);
        socket.off('typing', handleSocketTyping);
        socket.off('provider_status', handleSocketProviderStatus);
        socket.off('error', handleSocketError);
      };
    };

    const attach = async () => {
      const existing = getClientMessagesSocket();
      if (existing) {
        bindSocketListeners(existing);
        return;
      }

      const connected = await connectClientMessagesSocket();
      if (!isMounted || !connected) return;
      bindSocketListeners(connected);
    };

    void attach();

    return () => {
      isMounted = false;
      cleanup();
    };
  }, [
    handleSocketConversationUpdated,
    handleSocketError,
    handleSocketMessageRead,
    handleSocketNewMessage,
    handleSocketProviderStatus,
    handleSocketTyping,
  ]);

  useEffect(() => {
    if (!isSocketReady) return;

    const socket = getClientMessagesSocket();
    if (!socket?.connected) return;

    const previousProvider = joinedProviderRef.current;
    if (previousProvider && previousProvider !== resolvedActiveProvider) {
      socket.emit('leave_conversation', { providerId: previousProvider });
      stopTyping(previousProvider);
    }

    if (!resolvedActiveProvider) {
      joinedProviderRef.current = null;
      return;
    }

    if (joinedProviderRef.current !== resolvedActiveProvider) {
      socket.emit('join_conversation', { providerId: resolvedActiveProvider });
      joinedProviderRef.current = resolvedActiveProvider;
    }

    emitMarkRead(resolvedActiveProvider);
  }, [connectionEpoch, emitMarkRead, isSocketReady, resolvedActiveProvider, stopTyping]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, isProviderTyping]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(`(max-width: ${TABLET_BREAKPOINT}px)`);
    const onChange = () => {
      setIsTablet(window.innerWidth <= TABLET_BREAKPOINT);
    };

    mediaQuery.addEventListener('change', onChange);
    onChange();
    return () => mediaQuery.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!resolvedActiveProvider) return;

    const onFocus = () => emitMarkRead(resolvedActiveProvider);
    const onVisibilityChange = () => {
      if (!document.hidden) emitMarkRead(resolvedActiveProvider);
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [emitMarkRead, resolvedActiveProvider]);

  useEffect(
    () => () => {
      const joinedProviderId = joinedProviderRef.current;
      const socket = getClientMessagesSocket();

      stopTyping(joinedProviderId ?? undefined);
      if (joinedProviderId && socket?.connected) {
        socket.emit('leave_conversation', { providerId: joinedProviderId });
      }
    },
    [stopTyping]
  );

  const handleSend = () => {
    const content = input.trim();
    if (!content || !resolvedActiveProvider) return;

    const socket = getClientMessagesSocket();
    if (!socket?.connected) {
      toast.error(t('messages.reconnecting'));
      return;
    }

    socket.emit('send_message', { providerId: resolvedActiveProvider, content });
    stopTyping(resolvedActiveProvider);
    setInput('');
  };

  // Uploads the chosen file, then sends it (with any typed text) as one message.
  const handleFileChosen = async (file: File | undefined) => {
    if (!file || !resolvedActiveProvider) return;
    const socket = getClientMessagesSocket();
    if (!socket?.connected) {
      toast.error(t('messages.reconnecting'));
      return;
    }

    setUploading(true);
    try {
      const uploaded = await clientPortalApi.uploadMessageAttachment(resolvedActiveProvider, file);
      const content = input.trim();
      socket.emit('send_message', {
        providerId: resolvedActiveProvider,
        ...(content && { content }),
        ...uploaded,
      });
      stopTyping(resolvedActiveProvider);
      setInput('');
    } catch (error) {
      toast.error(
        error instanceof ApiError && error.message ? error.message : t('messages.attachFailed')
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);

    if (!resolvedActiveProvider) return;

    const socket = getClientMessagesSocket();
    if (!socket?.connected) return;

    if (!value.trim()) {
      stopTyping(resolvedActiveProvider);
      return;
    }

    if (!hasTypingStartedRef.current) {
      socket.emit('typing_start', { providerId: resolvedActiveProvider });
      hasTypingStartedRef.current = true;
    }

    scheduleTypingStop();
  };

  const isCompactLayout = isMobile || isTablet;
  const showList = !resolvedActiveProvider || !isCompactLayout;
  const showChat = Boolean(resolvedActiveProvider);

  return (
    <div className='flex h-[calc(100dvh-9.5rem)] min-h-[28rem] flex-col space-y-3 sm:space-y-4 lg:h-[calc(100dvh-8.5rem)]'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className='text-xl font-bold sm:text-2xl'>{t('messages.title')}</h1>
        <p className='text-sm text-muted-foreground sm:text-base'>{t('messages.subtitle')}</p>
      </motion.div>

      <div className='flex flex-1 gap-4 overflow-hidden'>
        <AnimatePresence mode='wait'>
          {showList && (
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className={`overflow-hidden rounded-xl border border-border bg-card ${
                isCompactLayout ? 'w-full' : 'w-72 shrink-0 xl:w-80'
              } flex flex-col`}
            >
              <div className='border-b border-border p-3'>
                <h2 className='text-sm font-semibold text-muted-foreground'>
                  {t('messages.conversations')}
                </h2>
              </div>
              <div className='flex-1 overflow-y-auto'>
                {isLoadingConversations ? (
                  <div className='flex h-full min-h-52 items-center justify-center p-6 text-center'>
                    <div className='flex items-center gap-2 text-muted-foreground'>
                      <ModernSpinner size='sm' color='primary' />
                      <p className='text-sm'>{t('messages.loadingConversations')}</p>
                    </div>
                  </div>
                ) : conversationRows.length === 0 ? (
                  <div className='flex h-full min-h-52 items-center justify-center p-6 text-center'>
                    <p className='text-sm text-muted-foreground'>{t('messages.noConversations')}</p>
                  </div>
                ) : (
                  conversationRows.map((conversation, i) => {
                    const isActive = resolvedActiveProvider === conversation.providerId;
                    return (
                      <motion.button
                        key={conversation.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05, duration: 0.3 }}
                        onClick={() => {
                          setActiveProvider(conversation.providerId);
                          setIsProviderTyping(false);
                        }}
                        className={`w-full border-b border-border/50 p-3.5 text-start transition-colors hover:bg-muted/50 flex items-center gap-3 ${
                          isActive ? 'border-s-2 border-s-primary bg-primary/5' : ''
                        }`}
                      >
                        <div className='relative shrink-0'>
                          <Avatar className='h-10 w-10'>
                            <AvatarFallback className='bg-primary/10 text-xs font-medium text-primary'>
                              {conversation.avatarInitials ||
                                getInitials(conversation.businessName)}
                            </AvatarFallback>
                          </Avatar>
                          <span
                            className={`absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-card ${
                              onlineProviders.has(conversation.providerId)
                                ? 'bg-green-500'
                                : 'bg-gray-400'
                            }`}
                          />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <div className='flex items-center justify-between gap-2'>
                            <span className='truncate text-sm font-semibold'>
                              {conversation.businessName}
                            </span>
                            <div className='flex items-center gap-1.5'>
                              {conversation.clientUnreadCount > 0 && (
                                <Badge className='h-5 min-w-5 rounded-full px-1.5 text-[10px]'>
                                  {conversation.clientUnreadCount}
                                </Badge>
                              )}
                              {conversation.lastMessageAt && (
                                <span className='shrink-0 text-[10px] text-muted-foreground'>
                                  {formatTimestamp(
                                    conversation.lastMessageAt,
                                    language,
                                    t('messages.justNow')
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                          {conversation.lastMessageContent && (
                            <p className='mt-0.5 truncate text-xs text-muted-foreground'>
                              {conversation.lastMessageContent}
                            </p>
                          )}
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode='wait'>
          {showChat ? (
            <motion.div
              key={resolvedActiveProvider}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className='flex flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card'
            >
              <div className='flex items-center gap-3 border-b border-border p-3'>
                {isCompactLayout && (
                  <Button
                    variant='ghost'
                    size='icon'
                    onClick={() => {
                      setActiveProvider(null);
                      setIsProviderTyping(false);
                    }}
                    className='shrink-0'
                    aria-label={t('messages.back')}
                  >
                    <ArrowLeft size={18} className='rtl:rotate-180' />
                  </Button>
                )}
                <Avatar className='h-8 w-8 shrink-0'>
                  <AvatarFallback className='bg-primary/10 text-xs text-primary'>
                    {activeConversation
                      ? activeConversation.avatarInitials ||
                        getInitials(activeConversation.businessName)
                      : '??'}
                  </AvatarFallback>
                </Avatar>
                <div className='min-w-0'>
                  <p className='truncate text-sm font-semibold'>
                    {activeConversation?.businessName} Team
                  </p>
                  <div className='flex items-center gap-1.5'>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        activeConversation && onlineProviders.has(activeConversation.providerId)
                          ? 'bg-green-500'
                          : 'bg-gray-400'
                      }`}
                    />
                    <p className='truncate text-[11px] text-muted-foreground'>
                      {activeConversation && onlineProviders.has(activeConversation.providerId)
                        ? t('messages.online')
                        : t('messages.offline')}
                    </p>
                  </div>
                </div>
              </div>

              <div className='flex-1 space-y-4 overflow-y-auto p-3 sm:p-4'>
                {isLoadingMessages ? (
                  <div className='flex h-full min-h-44 items-center justify-center text-center'>
                    <div className='flex items-center gap-2 text-muted-foreground'>
                      <ModernSpinner size='sm' color='primary' />
                      <p className='text-sm'>{t('messages.loadingMessages')}</p>
                    </div>
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className='flex h-full min-h-44 items-center justify-center text-center'>
                    <p className='text-sm text-muted-foreground'>{t('messages.noMessages')}</p>
                  </div>
                ) : (
                  activeMessages.map((message, i) => {
                    const isClient = message.sender === 'client';
                    return (
                      <motion.div
                        key={message.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.03, duration: 0.3 }}
                        className={`flex gap-3 ${isClient ? 'flex-row-reverse' : ''}`}
                      >
                        <Avatar className='h-8 w-8 shrink-0'>
                          <AvatarFallback
                            className={
                              isClient
                                ? 'bg-primary/10 text-xs text-primary'
                                : 'bg-secondary/10 text-xs text-secondary'
                            }
                          >
                            {isClient
                              ? 'YO'
                              : activeConversation
                                ? activeConversation.avatarInitials ||
                                  getInitials(activeConversation.businessName)
                                : '??'}
                          </AvatarFallback>
                        </Avatar>
                        <div
                          className={`max-w-[82%] space-y-1 sm:max-w-[75%] ${
                            isClient ? 'items-end text-right' : ''
                          }`}
                        >
                          <div
                            className={`flex items-center gap-2 ${isClient ? 'justify-end' : ''}`}
                          >
                            <span className='text-xs font-medium'>
                              {message.senderName ||
                                (isClient ? t('messages.you') : t('messages.support'))}
                            </span>
                            <span className='text-[10px] text-muted-foreground'>
                              {formatTimestamp(message.timestamp, language, t('messages.justNow'))}
                            </span>
                          </div>
                          {message.content && (
                            <div
                              className={`inline-block rounded-2xl px-4 py-2.5 text-sm [overflow-wrap:anywhere] ${
                                isClient
                                  ? 'rounded-ee-md bg-primary text-primary-foreground'
                                  : 'rounded-es-md bg-muted text-foreground'
                              }`}
                            >
                              {message.content}
                            </div>
                          )}
                          {(message.attachments ?? []).map((attachment) => (
                            <AttachmentCard
                              key={attachment.url}
                              attachment={attachment}
                              mine={isClient}
                            />
                          ))}
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <AnimatePresence>
                  {isProviderTyping && (
                    <motion.div
                      key='typing-indicator'
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.2 }}
                      className='flex gap-3'
                    >
                      <Avatar className='h-8 w-8 shrink-0'>
                        <AvatarFallback className='bg-secondary/10 text-xs text-secondary'>
                          {activeConversation
                            ? activeConversation.avatarInitials ||
                              getInitials(activeConversation.businessName)
                            : '??'}
                        </AvatarFallback>
                      </Avatar>
                      <div className='space-y-1'>
                        <span className='text-xs font-medium'>
                          {activeConversation?.businessName ?? t('messages.provider')}
                        </span>
                        <div className='inline-flex items-center gap-1 rounded-2xl rounded-es-md bg-muted px-4 py-3'>
                          <span className='h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]' />
                          <span className='h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]' />
                          <span className='h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60' />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div ref={bottomRef} />
              </div>

              <div className='flex items-center gap-2 border-t border-border p-2.5 sm:p-3'>
                <input
                  ref={fileInputRef}
                  type='file'
                  className='hidden'
                  accept={ATTACHMENT_ACCEPT}
                  onChange={(e) => void handleFileChosen(e.target.files?.[0])}
                />
                <Button
                  variant='ghost'
                  size='icon'
                  className='shrink-0 text-muted-foreground'
                  aria-label={t('messages.attach')}
                  title={t('messages.attach')}
                  disabled={uploading || !resolvedActiveProvider}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? <ModernSpinner size='sm' /> : <Paperclip size={18} />}
                </Button>
                <Input
                  value={input}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={t('messages.typeMessage')}
                  className='flex-1'
                />
                <motion.div whileTap={{ scale: 0.9 }}>
                  <Button
                    onClick={handleSend}
                    size='icon'
                    aria-label={t('messages.send')}
                    className='gradient-bg shrink-0 text-primary-foreground'
                  >
                    <Send size={16} />
                  </Button>
                </motion.div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {!resolvedActiveProvider && !isCompactLayout && conversationRows.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className='flex flex-1 items-center justify-center rounded-xl border border-border bg-card'
          >
            <div className='space-y-2 text-center'>
              <MessageSquare className='mx-auto h-10 w-10 text-muted-foreground/40' />
              <p className='text-sm text-muted-foreground'>{t('messages.selectConversation')}</p>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default PortalMessages;
