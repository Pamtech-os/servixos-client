'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { motion } from 'framer-motion';
import {
  DollarSign,
  CreditCard,
  ScrollText,
  FileText,
  MessageSquare,
  FolderOpen,
  Banknote,
  Receipt,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePortalDashboardQuery, usePortalInvoicesQuery } from '@/lib/server-state/hooks';
import { formatContractAmount } from '@/lib/api/portal-api';
import ReviewPromptBanner from '@/components/ReviewPromptBanner';
import { useAppAccess } from '@/hooks/useAppAccess';

const PortalDashboard = () => {
  const { t, language } = useI18n();
  const { data: dashboard, isPending } = usePortalDashboardQuery();
  const isInitialLoading = isPending && !dashboard;
  // The dashboard totals carry no currency; the business's invoices do (all in one currency).
  const { data: invoices } = usePortalInvoicesQuery();
  const currency = invoices?.[0]?.currency;
  const total = (amount: number) =>
    currency ? formatContractAmount(amount, currency) : amount.toLocaleString(language);

  const outstandingBalance = dashboard?.outstandingBalance;
  const totalPaid = dashboard?.totalPaid;
  const pendingContracts = dashboard?.pendingContracts;
  const activities = dashboard?.activities ?? [];
  const showActivity = useAppAccess().isModuleOn('activity');

  const statCards = [
    {
      label: t('dashboard.outstanding'),
      value: typeof outstandingBalance === 'number' ? total(outstandingBalance) : '...',
      icon: DollarSign,
      color: 'text-destructive',
      bg: 'bg-destructive/10',
    },
    {
      label: t('dashboard.totalPaid'),
      value: typeof totalPaid === 'number' ? total(totalPaid) : '...',
      icon: CreditCard,
      color: 'text-emerald-600',
      bg: 'bg-emerald-500/10',
    },
    {
      label: t('dashboard.pendingContracts'),
      value: typeof pendingContracts === 'number' ? pendingContracts.toLocaleString(language) : '...',
      icon: ScrollText,
      color: 'text-amber-600',
      bg: 'bg-amber-500/10',
    },
  ];

  const activityIcons: Record<string, typeof FileText> = {
    invoice: Receipt,
    payment: Banknote,
    contract: ScrollText,
    file: FolderOpen,
    message: MessageSquare,
  };

  return (
    <div className='space-y-5 sm:space-y-8'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className='text-xl font-bold sm:text-2xl'>{t('dashboard.title')}</h1>
        <p className='text-sm text-muted-foreground sm:text-base'>{t('dashboard.subtitle')}</p>
      </motion.div>

      <ReviewPromptBanner />

      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        {statCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1, duration: 0.4 }}
          >
            <Card className='border border-border'>
              <CardContent className='flex items-center gap-3 p-4 sm:gap-4 sm:p-6'>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${card.bg}`}
                >
                  <card.icon className={`h-5 w-5 sm:h-6 sm:w-6 ${card.color}`} />
                </div>
                <div className='min-w-0'>
                  <p className='text-xs text-muted-foreground sm:text-sm'>{card.label}</p>
                  <p className='text-xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-2xl'>
                    {card.value}
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {showActivity && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.recentActivity')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className='space-y-3'>
                {isInitialLoading ? (
                  <div className='flex items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground'>
                    <Loader2 className='h-4 w-4 animate-spin' />
                    <p className='text-sm'>{t('dashboard.loadingActivity')}</p>
                  </div>
                ) : activities.length === 0 ? (
                  <div className='rounded-lg border border-dashed border-border p-8 text-center'>
                    <p className='text-sm text-muted-foreground'>
                      {t('dashboard.noActivity')}
                    </p>
                  </div>
                ) : (
                  activities.slice(0, 10).map((activity, i) => {
                    const Icon = activityIcons[activity.type] || FileText;
                    return (
                      <motion.div
                        key={activity.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.4 + i * 0.05, duration: 0.3 }}
                        className='flex items-start gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-muted/50 sm:items-center'
                      >
                        <div className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10'>
                          <Icon className='h-4 w-4 text-primary' />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <p className='text-sm font-medium leading-snug sm:truncate'>
                            {activity.description}
                          </p>
                          <span className='mt-1 block text-xs text-muted-foreground sm:hidden'>
                            {activity.date}
                          </span>
                        </div>
                        <span className='hidden shrink-0 text-xs text-muted-foreground sm:block'>
                          {activity.date}
                        </span>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </div>
  );
};

export default PortalDashboard;
