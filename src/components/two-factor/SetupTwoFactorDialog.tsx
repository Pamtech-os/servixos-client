'use client';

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

const STEP_LABELS = ['Get ready', 'Add to app', 'Verify', 'Save codes'] as const;

const SETUP_EXPIRED_MESSAGE =
  'Your setup code expired after 10 minutes. Enter your password to get a new QR code.';

const STEP_COPY: Record<Step, { title: string; description: string }> = {
  password: {
    title: 'Turn on two-factor authentication',
    description:
      'Each time you sign in, you’ll enter your password and then a 6-digit code from an app on your phone. Setup takes about 2 minutes.',
  },
  scan: {
    title: 'Add your account to the app',
    description: 'Link your authenticator app to your Client Portal account.',
  },
  verify: {
    title: 'Enter the code from your app',
    description: 'This confirms your app is set up correctly.',
  },
  codes: {
    title: 'Save your recovery codes',
    description:
      'If you lose your phone, you can sign in with one of these codes instead of an app code.',
  },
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

const ExpiryNote = ({ secondsLeft }: { secondsLeft: number }) => (
  <p className='flex items-center gap-1.5 text-xs text-muted-foreground'>
    <Clock className='h-3.5 w-3.5' />
    This setup expires in <span className='font-medium tabular-nums'>{formatCountdown(secondsLeft)}</span>
  </p>
);

interface SetupTwoFactorDialogProps {
  onClose: () => void;
}

const SetupTwoFactorDialog = ({ onClose }: SetupTwoFactorDialogProps) => {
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

  const handleSetupExpired = useCallback(() => restartSetup(SETUP_EXPIRED_MESSAGE), [restartSetup]);
  const secondsLeft = useCountdown(setupDeadline, handleSetupExpired);

  const handlePasswordSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) {
      setErrors({ password: 'Enter your current password to continue' });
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
      setErrors({ code: validationError });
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
          restartSetup(SETUP_EXPIRED_MESSAGE);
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
      toast.error('Could not copy. Select the key and copy it manually.');
    }
  };

  const handleDone = () => {
    toast.success('Two-factor authentication is on. You’ll be asked for a code next time you sign in.');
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
        <StepIndicator steps={STEP_LABELS} current={STEPS.indexOf(step)} />

        <DialogHeader>
          <DialogTitle>{STEP_COPY[step].title}</DialogTitle>
          <DialogDescription>{STEP_COPY[step].description}</DialogDescription>
        </DialogHeader>

        {step === 'password' && (
          <form onSubmit={handlePasswordSubmit} className='space-y-4'>
            <div className='space-y-2 rounded-lg border border-border bg-muted/40 p-3'>
              <p className='flex items-center gap-2 text-sm font-medium'>
                <Smartphone className='h-4 w-4 text-primary' /> Before you start
              </p>
              <p className='text-sm text-muted-foreground'>
                Install a free authenticator app on your phone if you don’t have one, such as{' '}
                {AUTHENTICATOR_APPS.slice(0, -1).join(', ')} or {AUTHENTICATOR_APPS.at(-1)}. You can
                get them from the App Store or Google Play.
              </p>
            </div>

            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-password'>Current password</Label>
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
                  We ask for your password to make sure it’s really you.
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
                'Continue'
              )}
            </Button>
          </form>
        )}

        {step === 'scan' && setup && (
          <div className='space-y-4'>
            <InstructionList
              items={[
                'Open the authenticator app on your phone.',
                <>
                  Tap <span className='font-medium text-foreground'>+</span> or{' '}
                  <span className='font-medium text-foreground'>Add account</span>, then choose{' '}
                  <span className='font-medium text-foreground'>Scan a QR code</span>.
                </>,
                'Point your phone’s camera at the code below.',
              ]}
            />

            <div className='flex justify-center'>
              {/* eslint-disable-next-line @next/next/no-img-element -- server-generated data URL */}
              <img
                src={setup.qrCodeDataUrl}
                alt='QR code to scan with your authenticator app'
                width={192}
                height={192}
                className='h-48 w-48 rounded-lg border border-border bg-white p-2'
              />
            </div>

            <Button type='button' variant='outline' className='w-full sm:hidden' asChild>
              <a href={setup.otpauthUrl}>
                <ExternalLink /> Using this phone? Open in authenticator app
              </a>
            </Button>

            <div className='space-y-1.5'>
              <p className='text-xs text-muted-foreground'>
                Can’t scan? In your app choose <span className='font-medium'>Enter a setup key</span>,
                use <span className='font-medium'>Servix OS</span> as the name, pick{' '}
                <span className='font-medium'>Time based</span> if asked, and paste this key:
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
                  aria-label='Copy setup key'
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
              I’ve added it, continue
            </Button>
          </div>
        )}

        {step === 'verify' && (
          <form onSubmit={handleCodeSubmit} className='space-y-4'>
            <InstructionList
              items={[
                <>
                  In your app, find the entry named{' '}
                  <span className='font-medium text-foreground'>Servix OS</span>.
                </>,
                'Type the 6-digit code it shows below. The code changes every 30 seconds, so if it’s about to change, wait for the new one.',
              ]}
            />

            <TwoFactorCodeField
              ref={codeInputRef}
              id='two-factor-setup-code'
              label='6-digit code'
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
                <ArrowLeft /> Back
              </Button>
              <Button
                type='submit'
                className='gradient-bg flex-1 text-primary-foreground'
                disabled={enable.isPending || locked}
              >
                {enable.isPending ? (
                  <ModernSpinner size='sm' color='primary-foreground' />
                ) : (
                  'Verify and turn on'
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
