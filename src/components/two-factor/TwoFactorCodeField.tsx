'use client';

import { useT } from '@/i18n/I18nProvider';
import { forwardRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  APP_CODE_LENGTH,
  RECOVERY_CODE_LENGTH,
  sanitizeCodeInput,
  type TwoFactorCodeMode,
} from '@/lib/two-factor';

interface TwoFactorCodeFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  mode: TwoFactorCodeMode;
  /** Omit to hide the recovery-code toggle (e.g. confirming setup needs an app code). */
  onModeChange?: (mode: TwoFactorCodeMode) => void;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
}

const TwoFactorCodeField = forwardRef<HTMLInputElement, TwoFactorCodeFieldProps>(
  ({ id, value, onChange, mode, onModeChange, error, disabled, autoFocus, label }, ref) => {
    const t = useT();
    const isApp = mode === 'app';

    return (
      <div className='space-y-2'>
        <Label htmlFor={id}>{label ?? (isApp ? t('twoFactor.authCode') : t('twoFactor.recoveryCode'))}</Label>
        <Input
          ref={ref}
          id={id}
          name='code'
          value={value}
          onChange={(event) => onChange(sanitizeCodeInput(event.target.value, mode))}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete={isApp ? 'one-time-code' : 'off'}
          inputMode={isApp ? 'numeric' : 'text'}
          // Recovery codes may be typed with the dash and spaces, which the server ignores.
          maxLength={isApp ? APP_CODE_LENGTH : RECOVERY_CODE_LENGTH + 2}
          placeholder={isApp ? '123456' : 'ABCDE-FGHJK'}
          spellCheck={false}
          autoCapitalize={isApp ? undefined : 'characters'}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`text-center font-mono text-lg tracking-[0.3em] ${error ? 'border-destructive' : ''}`}
        />
        {error && (
          <p id={`${id}-error`} className='text-xs text-destructive'>
            {error}
          </p>
        )}
        {onModeChange && (
          <button
            type='button'
            disabled={disabled}
            onClick={() => onModeChange(isApp ? 'recovery' : 'app')}
            className='text-xs text-primary hover:underline disabled:pointer-events-none disabled:opacity-50'
          >
            {isApp ? t('twoFactor.useRecovery') : t('twoFactor.useApp')}
          </button>
        )}
      </div>
    );
  }
);
TwoFactorCodeField.displayName = 'TwoFactorCodeField';

export default TwoFactorCodeField;
