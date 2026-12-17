'use client';

import { rich } from '@/i18n/rich';
import type { TranslationKey } from '@/i18n/translate';
import { useI18n, useT } from '@/i18n/I18nProvider';
import { useCallback, useRef, useState } from 'react';
import { ArrowLeft, Check, Clock, Copy, ExternalLink, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ModernSpinner from '@/components/ModernSpinner';
import RecoveryCodesPanel from '@/components/two-factor/RecoveryCodesPanel';
import StepIndicator from '@/components/two-factor/StepIndicator';
import TwoFactorCodeField from '@/components/two-factor/TwoFactorCodeField';
import { useTwoFactorSettingsError } from '@/components/two-factor/useTwoFactorSettingsError';
import { useAuth } from '@/contexts/AuthContext';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import type { PortalTwoFactorSetup } from '@/lib/api/portal-api';
import {
  useEnableTwoFactorMutation,
  useStartTwoFactorSetupMutation,
} from '@/lib/server-state/hooks';
import { AUTHENTICATOR_APPS, validateTwoFactorCode } from '@/lib/two-factor';

const STEPS = ['password', 'scan', 'verify', 'codes'] as const;
type Step = (typeof STEPS)[number];

const STEP_LABEL_KEYS = [
  'twoFactor.stepReady',
  'twoFactor.stepAdd',
  'twoFactor.stepVerify',
  'twoFactor.stepCodes',
] as const satisfies readonly TranslationKey[];

const STEP_COPY: Record<Step, { title: TranslationKey; description: TranslationKey }> = {
  password: { title: 'twoFactor.titlePassword', description: 'twoFactor.descPassword' },
  scan: { title: 'twoFactor.titleScan', description: 'twoFactor.descScan' },
  verify: { title: 'twoFactor.titleVerify', description: 'twoFactor.descVerify' },
  codes: { title: 'twoFactor.titleCodes', description: 'twoFactor.descCodes' },
};

const InstructionList = ({ items }: { items: React.ReactNode[] }) => (
  <ol className='space-y-2 text-sm'>
    {items.map((item, index) => (
      <li key={index} className='flex gap-2.5'>
        <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary'>
          {index + 1}
        </span>
        <span className='text-muted-foreground'>{item}</span>
      </li>
    ))}
  </ol>
);

const ExpiryNote = ({ secondsLeft }: { secondsLeft: number }) => {
  const t = useT();
  return (
    <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
      <Clock className='h-3.5 w-3.5' />
      {rich(t('twoFactor.expiresIn'), {
        time: <span className='font-medium tabular-nums'>{formatCountdown(secondsLeft)}</span>,
      })}
    </p>
  );
};

interface SetupTwoFactorDialogProps {
  onClose: () => void;
}

const SetupTwoFactorDialog = ({ onClose }: SetupTwoFactorDialogProps) => {
  const { t, language } = useI18n();
  const { auth } = useAuth();
  const [step, setStep] = useState<Step>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<PortalTwoFactorSetup | null>(null);
  const [setupDeadline, setSetupDeadline] = useState<number | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [errors, setErrors] = useState<{ password?: string; code?: string; form?: string }>({});
  const [locked, setLocked] = useState(false);
  const [keyCopied, setKeyCopied] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const startSetup = useStartTwoFactorSetupMutation();
  const enable = useEnableTwoFactorMutation();
  const handleSettingsError = useTwoFactorSettingsError(onClose);

  const restartSetup = useCallback((message: string) => {
    setSetup(null);
    setSetupDeadline(null);
    setCode('');
    setLocked(false);
    setStep('password');
    setErrors({ form: message });
  }, []);

  const handleSetupExpired = useCallback(
    () => restartSetup(t('twoFactor.setupExpired')),
    [restartSetup, t]
  );
  const secondsLeft = useCountdown(setupDeadline, handleSetupExpired);

  const handlePasswordSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setErrors({ password: t('twoFactor.enterPassword') });
      return;
    }

    setErrors({});
    startSetup.mutate(password, {
      onSuccess: (data) => {
        setSetup(data);
        setSetupDeadline(Date.now() + data.expiresIn * 1000);
        setPassword('');
        setKeyCopied(false);
        setStep('scan');
      },
      onError: (error) => {
        const info = handleSettingsError(error);
        if (!info) return;
        setErrors(
          info.kind === 'incorrect_password' ? { password: info.message } : { form: info.message }
        );
      },
    });
  };

  const handleCodeSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (locked) return;

    const validationError = validateTwoFactorCode(code, 'app');
    if (validationError) {
      setErrors({ code: t(validationError) });
      return;
    }

    setErrors({});
    enable.mutate(code, {
      onSuccess: (codes) => {
        setSetup(null);
        setSetupDeadline(null);
        setRecoveryCodes(codes);
        setStep('codes');
      },
      onError: (error) => {
        const info = handleSettingsError(error);
        if (!info) return;

        if (info.kind === 'restart_setup') {
          restartSetup(t('twoFactor.setupExpired'));
          return;
        }

        setCode('');
        if (info.kind === 'locked') setLocked(true);
        if (info.kind === 'invalid_code' || info.kind === 'locked') {
          setErrors({ code: info.message });
          requestAnimationFrame(() => codeInputRef.current?.focus());
        } else {
          setErrors({ form: info.message });
        }
      },
    });
  };

  const handleCopyKey = async () => {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.manualEntryKey.replace(/\s/g, ''));
      setKeyCopied(true);
    } catch {
      toast.error(t('twoFactor.copyKeyFailed'));
    }
  };

  const handleDone = () => {
    toast.success(t('twoFactor.enabled'));
    onClose();
  };

  const isCodesStep = step === 'codes';

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Recovery codes are shown once; only the Done button (after confirming) may close.
        if (!open && !isCodesStep) onClose();
      }}
    >
      <DialogContent
        className='max-h-[90vh] max-w-md overflow-y-auto'
        hideCloseButton={isCodesStep}
        onEscapeKeyDown={(event) => {
          if (isCodesStep) event.preventDefault();
        }}
      >
        <StepIndicator
          steps={STEP_LABEL_KEYS.map((key) => t(key))}
          current={STEPS.indexOf(step)}
        />

        <DialogHeader>
          <DialogTitle>{t(STEP_COPY[step].title)}</DialogTitle>
          <DialogDescription>{t(STEP_COPY[step].description)}</DialogDescription>
        </DialogHeader>

        {step === 'password' && (
          <form onSubmit={handlePasswordSubmit} className='space-y-4'>
            <div className='space-y-2 rounded-lg border border-border bg-muted/40 p-3'>
              <p className='flex items-center gap-2 text-sm font-medium'>
                <Smartphone className='h-4 w-4 text-primary' /> {t('twoFactor.beforeStart')}
              </p>
              <p className='text-sm text-muted-foreground'>
                {t('twoFactor.installApp', {
                  apps: new Intl.ListFormat(language, { type: 'disjunction' }).format(
                    AUTHENTICATOR_APPS
                  ),
                })}
              </p>
            </div>

            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-password'>{t('twoFactor.currentPassword')}</Label>
              <Input
                id='two-factor-setup-password'
                type='password'
                autoComplete='current-password'
                autoFocus
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={errors.password ? 'border-destructive' : ''}
              />
              {errors.password ? (
                <p className='text-xs text-destructive'>{errors.password}</p>
              ) : (
                <p className='text-xs text-muted-foreground'>
                  {t('twoFactor.whyPassword')}
                </p>
              )}
            </div>
            {errors.form && <p className='text-xs text-destructive'>{errors.form}</p>}
            <Button
              type='submit'
              className='gradient-bg w-full text-primary-foreground'
              disabled={startSetup.isPending}
            >
              {startSetup.isPending ? (
                <ModernSpinner size='sm' color='primary-foreground' />
              ) : (
                t('twoFactor.continue')
              )}
            </Button>
          </form>
        )}

        {step === 'scan' && setup && (
          <div className='space-y-4'>
            <InstructionList
              items={[
                t('twoFactor.openApp'),
                rich(t('twoFactor.tapAdd'), {
                  plus: <span className='font-medium text-foreground'>+</span>,
                  add: (
                    <span className='font-medium text-foreground'>{t('twoFactor.addAccount')}</span>
                  ),
                  scan: <span className='font-medium text-foreground'>{t('twoFactor.scanQr')}</span>,
                }),
                t('twoFactor.pointCamera'),
              ]}
            />

            <div className='flex justify-center'>
              {/* eslint-disable-next-line @next/next/no-img-element -- server-generated data URL */}
              <img
                src={setup.qrCodeDataUrl}
                alt={t('twoFactor.qrAlt')}
                width={192}
                height={192}
                className='h-48 w-48 rounded-lg border border-border bg-white p-2'
              />
            </div>

            <Button type='button' variant='outline' className='w-full sm:hidden' asChild>
              <a href={setup.otpauthUrl}>
                <ExternalLink /> {t('twoFactor.openOnPhone')}
              </a>
            </Button>

            <div className='space-y-1.5'>
              <p className='text-xs text-muted-foreground'>
                {rich(t('twoFactor.cantScan'), {
                  setupKey: <span className='font-medium'>{t('twoFactor.setupKey')}</span>,
                  name: <span className='font-medium'>Servix OS</span>,
                  timeBased: <span className='font-medium'>{t('twoFactor.timeBased')}</span>,
                })}
              </p>
              <div className='flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2'>
                <code className='min-w-0 flex-1 select-all break-all font-mono text-sm'>
                  {setup.manualEntryKey}
                </code>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={() => void handleCopyKey()}
                  aria-label={t('twoFactor.copyKey')}
                >
                  {keyCopied ? <Check /> : <Copy />}
                </Button>
              </div>
            </div>

            <ExpiryNote secondsLeft={secondsLeft} />

            <Button
              type='button'
              className='gradient-bg w-full text-primary-foreground'
              onClick={() => {
                setErrors({});
                setStep('verify');
              }}
            >
              {t('twoFactor.addedContinue')}
            </Button>
          </div>
        )}

        {step === 'verify' && (
          <form onSubmit={handleCodeSubmit} className='space-y-4'>
            <InstructionList
              items={[
                rich(t('twoFactor.findEntry'), {
                  name: <span className='font-medium text-foreground'>Servix OS</span>,
                }),
                t('twoFactor.typeCode'),
              ]}
            />

            <TwoFactorCodeField
              ref={codeInputRef}
              id='two-factor-setup-code'
              label={t('twoFactor.sixDigit')}
              value={code}
              onChange={(value) => {
                setCode(value);
                if (errors.code && !locked) setErrors({});
              }}
              mode='app'
              error={errors.code}
              disabled={enable.isPending || locked}
              autoFocus
            />
            {errors.form && <p className='text-xs text-destructive'>{errors.form}</p>}

            <ExpiryNote secondsLeft={secondsLeft} />

            <div className='flex gap-2'>
              <Button
                type='button'
                variant='outline'
                onClick={() => {
                  setErrors({});
                  setStep('scan');
                }}
                disabled={enable.isPending}
              >
                <ArrowLeft /> {t('twoFactor.back')}
              </Button>
              <Button
                type='submit'
                className='gradient-bg flex-1 text-primary-foreground'
                disabled={enable.isPending || locked}
              >
                {enable.isPending ? (
                  <ModernSpinner size='sm' color='primary-foreground' />
                ) : (
                  t('twoFactor.verifyTurnOn')
                )}
              </Button>
            </div>
          </form>
        )}

        {isCodesStep && (
          <RecoveryCodesPanel codes={recoveryCodes} accountLabel={auth.userEmail} onDone={handleDone} />
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SetupTwoFactorDialog;
