'use client';

import { memo, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  FileText,
  FolderOpen,
  ScrollText,
  MessageSquare,
  Contact,
  Briefcase,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useUI } from '@/contexts/UIContext';
import { SECURITY_HREF } from '@/lib/two-factor';
import { usePortalUnreadMessagesCount } from '@/lib/server-state/hooks';
import servixLogo from '@/assets/servix-logo.png';

const MESSAGES_HREF = '/messages';

const formatUnread = (count: number) => (count > 99 ? '99+' : String(count));

const navItems = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Invoices', href: '/invoices', icon: FileText },
  { label: 'Files', href: '/files', icon: FolderOpen },
  { label: 'Contracts', href: '/contracts', icon: ScrollText },
  { label: 'Jobs', href: '/jobs', icon: Briefcase },
  { label: 'Messages', href: MESSAGES_HREF, icon: MessageSquare },
  { label: 'Contacts', href: '/contacts', icon: Contact },
] as const;

const accountItems = [
  { label: 'Profile', href: '/profile', icon: UserRound },
  { label: 'Security', href: SECURITY_HREF, icon: ShieldCheck },
] as const;

interface SidebarLogoProps {
  compact?: boolean;
}

const SidebarLogo = memo(({ compact = false }: SidebarLogoProps) => (
  <div className={compact ? 'flex min-w-0 items-center gap-2' : 'flex items-center gap-2 px-4 py-5'}>
    <Image
      src={servixLogo}
      alt='Client Portal'
      className={compact ? 'h-7 w-7 shrink-0' : 'h-8 w-8 shrink-0'}
      priority
    />
    <span
      className={`font-display font-bold ${
        compact ? 'max-w-[7.5rem] truncate text-sm sm:max-w-none sm:text-base' : 'text-lg'
      }`}
    >
      Client Portal
    </span>
  </div>
));
SidebarLogo.displayName = 'SidebarLogo';

const AppSidebar = () => {
  const pathname = usePathname();
  const currentPathname = pathname ?? '';
  const router = useRouter();
  const { logout } = useAuth();
  const { isDarkMode, toggleTheme, mobileSidebarOpen, setMobileSidebarOpen } = useUI();
  const unreadMessages = usePortalUnreadMessagesCount();

  useEffect(() => {
    [...navItems, ...accountItems].forEach((item) => {
      router.prefetch(item.href);
    });
  }, [router]);

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const navContent = (
    <div className='flex h-full flex-col'>
      <SidebarLogo />
      <nav className='flex-1 space-y-1 overflow-y-auto px-3 py-4'>
        {navItems.map((item) => {
          const isActive =
            currentPathname === item.href || currentPathname.startsWith(item.href + '/');
          const unread = item.href === MESSAGES_HREF ? unreadMessages : 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              onClick={() => setMobileSidebarOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <item.icon size={18} />
              <span className='flex-1'>{item.label}</span>
              {unread > 0 && (
                <span
                  className='inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-destructive-foreground'
                  aria-label={`${unread} unread ${unread === 1 ? 'message' : 'messages'}`}
                >
                  {formatUnread(unread)}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className='space-y-1 border-t border-border px-3 py-4'>
        {accountItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            onClick={() => setMobileSidebarOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              currentPathname === item.href
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <item.icon size={18} /> {item.label}
          </Link>
        ))}
        <button
          onClick={toggleTheme}
          className='flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
        >
          {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          {isDarkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
        <button
          onClick={() => void handleLogout()}
          className='flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-500 transition-colors hover:bg-destructive/10'
        >
          <LogOut size={18} /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className='fixed left-0 top-0 z-40 hidden h-screen w-60 border-r border-border bg-card lg:block'>
        {navContent}
      </aside>

      <div className='fixed left-0 right-0 top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden'>
        <SidebarLogo compact />
        <button
          onClick={() => setMobileSidebarOpen((prev) => !prev)}
          className='relative shrink-0 rounded-lg p-2 text-foreground'
          aria-label={unreadMessages > 0 ? `Open menu, ${unreadMessages} unread messages` : 'Open menu'}
        >
          {mobileSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          {!mobileSidebarOpen && unreadMessages > 0 && (
            <span className='absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-destructive ring-2 ring-card' />
          )}
        </button>
      </div>

      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className='fixed inset-0 z-50 bg-background/60 backdrop-blur-sm lg:hidden'
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className='fixed left-0 top-0 z-50 h-screen w-60 border-r border-border bg-card lg:hidden'
            >
              {navContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default AppSidebar;
