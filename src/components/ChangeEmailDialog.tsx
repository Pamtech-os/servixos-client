'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import ModernSpinner from '@/components/ModernSpinner';
import TwoFactorCodeField from '@/components/two-factor/TwoFactorCodeField';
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
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/client-api';
import type { PortalEmailChangeRequestInput } from '@/lib/api/portal-api';
import { queryKeys } from '@/lib/server-state/query-keys';
import {
  useConfirmEmailChangeMutation,
  usePortalTwoFactorStatusQuery,
  useRequestEmailChangeMutation,
} from '@/lib/server-state/hooks';
import { toRequestCode, validateTwoFactorCode, type TwoFactorCodeMode } from '@/lib/two-factor';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_CODE_LENGTH = 6;
// The request route allows 3 sends a minute; 30s between resends stays inside that.
const RESEND_COOLDOWN_SECONDS = 30;

// Exact server messages, so each error lands on the field it is about.
const SERVER_MESSAGES = {
  emailUnchanged: 'This is already your email address',
  emailInvalid: 'Enter a valid email address',
  emailRequired: 'Email address is required',
  emailUnavailable: 'This email address cannot be used',
  passwordWrong: 'Current password is incorrect',
  passwordRequired: 'Current password is required',
  stepUpRequired: 'Enter a code from your authenticator app or a recovery code to continue',
  stepUpInvalid: 'Invalid verification code',
  stepUpLockedPrefix: 'Too many incorrect codes;',
  emailCodeTooManyAttempts: 'Too many incorrect codes. Request a new one.',
} as const;

type RequestField = 'newEmail' | 'currentPassword' | 'twoFactorCode' | 'form';
type RequestErrors = Partial<Record<RequestField, string>>;
type Step = 'request' | 'verify';

interface ChangeEmailDialogProps {
  currentEmail: string;
  onClose: () => void;
}

const fallbackMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.';

const requestFieldFor = (message: string): RequestField => {
  switch (message) {
    case SERVER_MESSAGES.emailUnchanged:
    case SERVER_MESSAGES.emailInvalid:
    case SERVER_MESSAGES.emailRequired:
      return 'newEmail';
    case SERVER_MESSAGES.passwordWrong:
    case SERVER_MESSAGES.passwordRequired:
      return 'currentPassword';
    case SERVER_MESSAGES.stepUpRequired:
    case SERVER_MESSAGES.stepUpInvalid:
      return 'twoFactorCode';
    default:
      return message.startsWith(SERVER_MESSAGES.stepUpLockedPrefix) ? 'twoFactorCode' : 'form';
  }
};

/** Routes each message to its field by its English text, showing the translated one. */
const toRequestErrors = (messages: string[], englishMessages: string[]): RequestErrors => {
  const errors: RequestErrors = {};
  for (const [i, message] of messages.entries()) {
    const field = requestFieldFor(englishMessages[i] ?? message);
    errors[field] = errors[field] ? `${errors[field]}. ${message}` : message;
  }
  return errors;
};

const ChangeEmailDialog = ({ currentEmail, onClose }: ChangeEmailDialogProps) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const { data: twoFactorStatus } = usePortalTwoFactorStatusQuery();
  const requestChange = useRequestEmailChangeMutation();
  const confirmChange = useConfirmEmailChangeMutation();

  const [step, setStep] = useState<Step>('request');
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorMode, setTwoFactorMode] = useState<TwoFactorCodeMode>('app');
  // Set when the server asks for a code the cached 2FA status didn't predict.
  const [forceTwoFactor, setForceTwoFactor] = useState(false);
  const [requestErrors, setRequestErrors] = useState<RequestErrors>({});

  const [emailCode, setEmailCode] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [codeExhausted, setCodeExhausted] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  // The exact input that produced the current code, so "Send a new code" repeats it.
  const [sentInput, setSentInput] = useState<PortalEmailChangeRequestInput | null>(null);
  const emailCodeRef = useRef<HTMLInputElement>(null);

  const needsTwoFactor = Boolean(twoFactorStatus?.enabled) || forceTwoFactor;
  const busy = requestChange.isPending || confirmChange.isPending;

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const endSession = async (message: string, nextPath: string) => {
    toast.error(message);
    onClose();
    await logout();
    router.replace(nextPath);
  };

  /** Errors that apply to both steps. Returns true when fully handled. */
  const handleSharedError = (error: unknown): boolean => {
    if (!(error instanceof ApiError)) return false;
    if (error.statusCode === 401) {
      void endSession('Your session has expired. Please sign in again.', '/login?next=%2Fprofile');
      return true;
    }
    if (error.statusCode === 404) {
      void endSession(error.message || 'Account not found', '/login');
      return true;
    }
    return false;
  };

  const sendCode = async (input: PortalEmailChangeRequestInput): Promise<boolean> => {
    try {
      await requestChange.mutateAsync(input);
      setSentInput(input);
      setResendIn(RESEND_COOLDOWN_SECONDS);
      return true;
    } catch (error) {
      if (handleSharedError(error)) return false;

      if (error instanceof ApiError && error.statusCode === 429) {
        const locked = error.englishMessage.startsWith(SERVER_MESSAGES.stepUpLockedPrefix);
        setStep('request');
        setRequestErrors(
          locked
            ? { twoFactorCode: error.message }
            : { form: 'Too many requests. Please wait a minute and try again.' }
        );
        return false;
      }

      if (error instanceof ApiError && error.statusCode === 400) {
        const errors = toRequestErrors(error.messages, error.englishMessages);
        if (errors.twoFactorCode && !needsTwoFactor) {
          setForceTwoFactor(true);
          void queryClient.invalidateQueries({ queryKey: queryKeys.twoFactor });
        }
        if (errors.twoFactorCode) setTwoFactorCode('');
        setStep('request');
        setRequestErrors(errors);
        return false;
      }

      setStep('request');
      setRequestErrors({ form: fallbackMessage(error) });
      return false;
    }
  };

  const handleRequestSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const email = newEmail.trim().toLowerCase();
    const errors: RequestErrors = {};
    if (!email) errors.newEmail = 'Email address is required';
    else if (!EMAIL_PATTERN.test(email)) errors.newEmail = 'Enter a valid email address';
    else if (email === currentEmail.toLowerCase()) errors.newEmail = SERVER_MESSAGES.emailUnchanged;
    if (!currentPassword) errors.currentPassword = 'Current password is required';
    if (needsTwoFactor) {
      const codeError = validateTwoFactorCode(twoFactorCode, twoFactorMode);
      if (codeError) errors.twoFactorCode = codeError;
    }
    if (Object.keys(errors).length > 0) {
      setRequestErrors(errors);
      return;
    }

    setRequestErrors({});
    const sent = await sendCode({
      newEmail: email,
      currentPassword,
      ...(needsTwoFactor ? { twoFactorCode: toRequestCode(twoFactorCode, twoFactorMode) } : {}),
    });
    if (!sent) return;

    setEmailCode('');
    setVerifyError('');
    setCodeExhausted(false);
    setStep('verify');
  };

  const handleResend = async () => {
    const input = sentInput;
    if (!input || busy || resendIn > 0) return;
    // An authenticator code is single-use within its window, so a resend needs a fresh one.
    if (input.twoFactorCode) {
      setTwoFactorCode('');
      setRequestErrors({ twoFactorCode: 'Enter a new code to send another email' });
      setStep('request');
      return;
    }
    if (!(await sendCode(input))) return;
    setEmailCode('');
    setVerifyError('');
    setCodeExhausted(false);
    toast.success(`A new code was sent to ${input.newEmail}`);
    requestAnimationFrame(() => emailCodeRef.current?.focus());
  };

  const handleVerifySubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || codeExhausted) return;
    if (emailCode.length !== EMAIL_CODE_LENGTH) {
      setVerifyError(`Enter the ${EMAIL_CODE_LENGTH}-digit code from the email`);
      return;
    }

    setVerifyError('');
    try {
      const profile = await confirmChange.mutateAsync(emailCode);
      // Every session, this one included, was revoked by the change.
      toast.success(`Email updated. Sign in with ${profile.email}.`);
      onClose();
      await logout();
      router.replace(`/login?email=${encodeURIComponent(profile.email)}`);
    } catch (error) {
      if (handleSharedError(error)) return;

      if (error instanceof ApiError && error.statusCode === 409) {
        setStep('request');
        setRequestErrors({ newEmail: error.message || SERVER_MESSAGES.emailUnavailable });
        return;
      }
      if (error instanceof ApiError && error.statusCode === 429) {
        setVerifyError('Too many attempts. Please wait a minute and try again.');
        return;
      }
      if (error instanceof ApiError && error.statusCode === 400) {
        setCodeExhausted(error.englishMessage === SERVER_MESSAGES.emailCodeTooManyAttempts);
        setEmailCode('');
        setVerifyError(error.message);
        requestAnimationFrame(() => emailCodeRef.current?.focus());
        return;
      }
      setVerifyError(fallbackMessage(error));
    }
  };

  const clearRequestError = (field: RequestField) =>
    setRequestErrors((previous) =>
      previous[field] || previous.form ? { ...previous, [field]: undefined, form: undefined } : previous
    );

  const sentTo = sentInput?.newEmail ?? newEmail.trim();

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className='max-w-md'>
        {step === 'request' ? (
          <>
            <DialogHeader>
              <DialogTitle>Change email address</DialogTitle>
              <DialogDescription>
                We’ll send a 6-digit code to the new address. Your email won’t change until you
                enter it.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleRequestSubmit} className='space-y-4' noValidate>
              <div className='space-y-2'>
                <Label htmlFor='email-change-new'>New email address</Label>
                <Input
                  id='email-change-new'
                  type='email'
                  autoComplete='email'
                  autoFocus
                  value={newEmail}
                  onChange={(event) => {
                    setNewEmail(event.target.value);
                    clearRequestError('newEmail');
                  }}
                  disabled={busy}
                  aria-invalid={Boolean(requestErrors.newEmail) || undefined}
                  className={requestErrors.newEmail ? 'border-destructive' : ''}
                />
                {requestErrors.newEmail && (
                  <p className='text-xs text-destructive'>{requestErrors.newEmail}</p>
                )}
              </div>

              <div className='space-y-2'>
                <Label htmlFor='email-change-password'>Current password</Label>
                <Input
                  id='email-change-password'
                  type='password'
                  autoComplete='current-password'
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    clearRequestError('currentPassword');
                  }}
                  disabled={busy}
                  aria-invalid={Boolean(requestErrors.currentPassword) || undefined}
                  className={requestErrors.currentPassword ? 'border-destructive' : ''}
                />
                {requestErrors.currentPassword && (
                  <p className='text-xs text-destructive'>{requestErrors.currentPassword}</p>
                )}
              </div>

              {needsTwoFactor && (
                <TwoFactorCodeField
                  id='email-change-two-factor'
                  value={twoFactorCode}
                  onChange={(value) => {
                    setTwoFactorCode(value);
                    clearRequestError('twoFactorCode');
                  }}
                  mode={twoFactorMode}
                  onModeChange={(mode) => {
                    setTwoFactorMode(mode);
                    setTwoFactorCode('');
                    clearRequestError('twoFactorCode');
                  }}
                  error={requestErrors.twoFactorCode}
                  disabled={busy}
                />
              )}

              <div className='rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
                Once the change is confirmed you’ll be signed out everywhere and will sign in with
                the new address.
              </div>

              {requestErrors.form && <p className='text-xs text-destructive'>{requestErrors.form}</p>}

              <Button type='submit' className='w-full gradient-bg text-primary-foreground' disabled={busy}>
                {requestChange.isPending ? (
                  <ModernSpinner size='sm' color='primary-foreground' />
                ) : (
                  'Send code'
                )}
              </Button>
            </form>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className='flex items-center gap-2'>
                <MailCheck className='h-5 w-5 text-primary' /> Check your new inbox
              </DialogTitle>
              <DialogDescription>
                If <span className='font-medium text-foreground'>{sentTo}</span> can be used, we sent
                a 6-digit code to it. The code expires in 15 minutes.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleVerifySubmit} className='space-y-4' noValidate>
              <div className='space-y-2'>
                <Label htmlFor='email-change-code'>Verification code</Label>
                <Input
                  ref={emailCodeRef}
                  id='email-change-code'
                  inputMode='numeric'
                  autoComplete='one-time-code'
                  autoFocus
                  maxLength={EMAIL_CODE_LENGTH}
                  placeholder='000000'
                  value={emailCode}
                  onChange={(event) => {
                    setEmailCode(event.target.value.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH));
                    if (!codeExhausted) setVerifyError('');
                  }}
                  disabled={busy || codeExhausted}
                  aria-invalid={Boolean(verifyError) || undefined}
                  className={`tracking-[0.4em] ${verifyError ? 'border-destructive' : ''}`}
                />
                {verifyError && <p className='text-xs text-destructive'>{verifyError}</p>}
              </div>

              <Button
                type='submit'
                className='w-full gradient-bg text-primary-foreground'
                disabled={busy || codeExhausted || emailCode.length !== EMAIL_CODE_LENGTH}
              >
                {confirmChange.isPending ? (
                  <ModernSpinner size='sm' color='primary-foreground' />
                ) : (
                  'Confirm new email'
                )}
              </Button>

              <div className='flex items-center justify-between gap-2 text-sm'>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={() => {
                    setStep('request');
                    setTwoFactorCode('');
                    setRequestErrors({});
                  }}
                  disabled={busy}
                >
                  <ArrowLeft size={14} /> Use a different email
                </Button>
                <Button
                  type='button'
                  variant='link'
                  size='sm'
                  onClick={() => void handleResend()}
                  disabled={busy || resendIn > 0}
                >
                  {resendIn > 0 ? `Send a new code (${resendIn}s)` : 'Send a new code'}
                </Button>
              </div>

              <p className='text-xs text-muted-foreground'>
                No email? Check your spam folder and that the address is spelled correctly.
              </p>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ChangeEmailDialog;
