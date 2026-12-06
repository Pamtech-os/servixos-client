'use client';

import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronDown, Clock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ModernSpinner from '@/components/ModernSpinner';
import TwoFactorCodeField from '@/components/two-factor/TwoFactorCodeField';
import { useAuth } from '@/contexts/AuthContext';
import { formatCountdown, useCountdown } from '@/hooks/useCountdown';
import type { ClientTwoFactorChallenge } from '@/lib/api/client-api';
import {
  classifyTwoFactorError,
  toRequestCode,
  validateTwoFactorCode,
  type TwoFactorCodeMode,
} from '@/lib/two-factor';

const EXPIRED_MESSAGE = 'This sign-in attempt has expired; sign in again';

export type ActiveTwoFactorChallenge = ClientTwoFactorChallenge & {
  /** Epoch ms after which the challenge can no longer be used. */
  expiresAt: number;
};

interface TwoFactorChallengeFormProps {
  challenge: ActiveTwoFactorChallenge;
  onSuccess: (result: { mustChangePassword: boolean }) => void;
  /** Called when the challenge can no longer be used; the parent drops it and shows the password step. */
  onExpired: (message: string) => void;
  onBack: () => void;
}

const TwoFactorChallengeForm = ({
  challenge,
  onSuccess,
  onExpired,
  onBack,
}: TwoFactorChallengeFormProps) => {
  const { verifyTwoFactor } = useAuth();
  const [mode, setMode] = useState<TwoFactorCodeMode>('app');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const allowRecovery = challenge.methods.includes('recovery_code');

  const handleExpire = useCallback(() => onExpired(EXPIRED_MESSAGE), [onExpired]);
  const secondsLeft = useCountdown(challenge.expiresAt, handleExpire);

  const switchMode = (nextMode: TwoFactorCodeMode) => {
    setMode(nextMode);
    setCode('');
    if (!locked) setError('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading || locked) return;

    const validationError = validateTwoFactorCode(code, mode);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    setLoading(true);

    try {
      const result = await verifyTwoFactor(challenge.challengeToken, toRequestCode(code, mode));
      onSuccess(result);
    } catch (err) {
      const info = classifyTwoFactorError(err);

      switch (info.kind) {
        case 'challenge_expired':
          onExpired(info.message);
          return;
        case 'locked':
          setLocked(true);
          break;
        case 'invalid_code':
          requestAnimationFrame(() => inputRef.current?.focus());
          break;
      }

      setCode('');
      setError(info.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className='space-y-5'>
      <div className='flex flex-col items-center gap-2 text-center'>
        <div className='flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary'>
          <ShieldCheck className='h-5 w-5' />
        </div>
        <h2 className='font-display text-lg font-semibold'>Verify it’s you</h2>
        <p className='text-sm text-muted-foreground'>
          {mode === 'app' ? (
            <>
              Your account has two-factor authentication on. Open your authenticator app, find{' '}
              <span className='font-medium text-foreground'>Servix OS</span>, and enter the 6-digit
              code it shows.
            </>
          ) : (
            'Enter one of the 10-character recovery codes you saved when you turned on two-factor authentication. Each code works once.'
          )}
        </p>
      </div>

      <TwoFactorCodeField
        ref={inputRef}
        id='two-factor-code'
        value={code}
        onChange={(value) => {
          setCode(value);
          if (error && !locked) setError('');
        }}
        mode={mode}
        onModeChange={allowRecovery ? switchMode : undefined}
        error={error}
        disabled={loading || locked}
        autoFocus
      />

      <motion.div whileTap={{ scale: 0.97 }}>
        <Button
          type='submit'
          className='gradient-bg w-full text-primary-foreground'
          size='lg'
          disabled={loading || locked}
        >
          {loading ? <ModernSpinner size='md' color='primary-foreground' /> : 'Verify and sign in'}
        </Button>
      </motion.div>

      <p className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
        <Clock className='h-3.5 w-3.5' />
        Sign-in expires in{' '}
        <span className='font-medium tabular-nums'>{formatCountdown(secondsLeft)}</span>
      </p>

      <div className='rounded-lg border border-border'>
        <button
          type='button'
          onClick={() => setHelpOpen((open) => !open)}
          aria-expanded={helpOpen}
          className='flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium'
        >
          Having trouble?
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform ${helpOpen ? 'rotate-180' : ''}`}
          />
        </button>
        <AnimatePresence initial={false}>
          {helpOpen && (
            <motion.ul
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className='list-disc space-y-1.5 overflow-hidden px-3 pb-3 pl-7 text-xs text-muted-foreground'
            >
              <li>
                <span className='font-medium text-foreground'>Code not accepted?</span> Codes change
                every 30 seconds and each works once. Wait for a new one, then try again.
              </li>
              <li>
                <span className='font-medium text-foreground'>Still wrong?</span> Make sure your
                phone’s date and time are set automatically.
              </li>
              {allowRecovery && (
                <li>
                  <span className='font-medium text-foreground'>No access to your phone?</span>{' '}
                  <button
                    type='button'
                    onClick={() => switchMode('recovery')}
                    className='text-primary hover:underline'
                  >
                    Use a recovery code
                  </button>{' '}
                  instead.
                </li>
              )}
              <li>
                <span className='font-medium text-foreground'>Lost your phone and your recovery codes?</span>{' '}
                Contact your service provider. They can ask support to reset two-factor
                authentication after confirming who you are.
              </li>
            </motion.ul>
          )}
        </AnimatePresence>
      </div>

      <button
        type='button'
        onClick={onBack}
        className='mx-auto flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'
      >
        <ArrowLeft size={14} /> Back to sign in
      </button>
    </form>
  );
};

export default TwoFactorChallengeForm;
