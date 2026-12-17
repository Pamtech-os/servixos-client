'use client';

import { rich } from '@/i18n/rich';
import { useT } from '@/i18n/I18nProvider';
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
  const t = useT();
  const { verifyTwoFactor } = useAuth();
  const [mode, setMode] = useState<TwoFactorCodeMode>('app');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const allowRecovery = challenge.methods.includes('recovery_code');

  const handleExpire = useCallback(() => onExpired(t('twoFactor.expired')), [onExpired, t]);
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
      setError(t(validationError));
      return;
    }

    setError('');
    setLoading(true);

    try {
      const result = await verifyTwoFactor(challenge.challengeToken, toRequestCode(code, mode));
      onSuccess(result);
    } catch (err) {
      const info = classifyTwoFactorError(err, t);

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
        <h2 className='font-display text-lg font-semibold'>{t('twoFactor.verifyTitle')}</h2>
        <p className='text-sm text-muted-foreground'>
          {mode === 'app' ? (
            rich(t('twoFactor.appPrompt'), {
              app: <span className='font-medium text-foreground'>Servix OS</span>,
            })
          ) : (
            t('twoFactor.recoveryPrompt')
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
          {loading ? <ModernSpinner size='md' color='primary-foreground' /> : t('twoFactor.verifySignIn')}
        </Button>
      </motion.div>

      <p className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
        <Clock className='h-3.5 w-3.5' />
        {rich(t('twoFactor.signInExpires'), {
          time: <span className='font-medium tabular-nums'>{formatCountdown(secondsLeft)}</span>,
        })}
      </p>

      <div className='rounded-lg border border-border'>
        <button
          type='button'
          onClick={() => setHelpOpen((open) => !open)}
          aria-expanded={helpOpen}
          className='flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium'
        >
          {t('twoFactor.trouble')}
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
              className='list-disc space-y-1.5 overflow-hidden px-3 pb-3 ps-7 text-xs text-muted-foreground'
            >
              <li>
                {rich(t('twoFactor.notAccepted'), {
                  lead: (
                    <span className='font-medium text-foreground'>
                      {t('twoFactor.notAcceptedLead')}
                    </span>
                  ),
                })}
              </li>
              <li>
                {rich(t('twoFactor.stillWrong'), {
                  lead: (
                    <span className='font-medium text-foreground'>
                      {t('twoFactor.stillWrongLead')}
                    </span>
                  ),
                })}
              </li>
              {allowRecovery && (
                <li>
                  {rich(t('twoFactor.noPhone'), {
                    lead: (
                      <span className='font-medium text-foreground'>
                        {t('twoFactor.noPhoneLead')}
                      </span>
                    ),
                    link: (
                      <button
                        type='button'
                        onClick={() => switchMode('recovery')}
                        className='text-primary hover:underline'
                      >
                        {t('twoFactor.useRecovery')}
                      </button>
                    ),
                  })}
                </li>
              )}
              <li>
                {rich(t('twoFactor.lostAll'), {
                  lead: (
                    <span className='font-medium text-foreground'>
                      {t('twoFactor.lostAllLead')}
                    </span>
                  ),
                })}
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
        <ArrowLeft size={14} /> {t('twoFactor.backToSignIn')}
      </button>
    </form>
  );
};

export default TwoFactorChallengeForm;
