import type { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { ApiError } from '@/lib/api/client-api';

export type TwoFactorCodeMode = 'app' | 'recovery';

export const APP_CODE_LENGTH = 6;
export const RECOVERY_CODE_LENGTH = 10;
export const LOW_RECOVERY_CODES_THRESHOLD = 3;

const RECOVERY_CODE_PATTERN = /^[A-Z0-9]{10}$/;

/** Server ignores case, spaces and the dash; we strip them only to validate length. */
const compactRecoveryCode = (value: string): string => value.replace(/[\s-]/g, '').toUpperCase();

export const sanitizeCodeInput = (value: string, mode: TwoFactorCodeMode): string =>
  mode === 'app'
    ? value.replace(/\D/g, '').slice(0, APP_CODE_LENGTH)
    : value.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, RECOVERY_CODE_LENGTH + 2);

/** Returns an error key, or null when the code has the right shape for its mode. */
export const validateTwoFactorCode = (
  value: string,
  mode: TwoFactorCodeMode
): TranslationKey | null => {
  if (mode === 'app') {
    return /^\d{6}$/.test(value) ? null : 'twoFactor.enterAppCode';
  }
  return RECOVERY_CODE_PATTERN.test(compactRecoveryCode(value))
    ? null
    : 'twoFactor.enterRecovery';
};

export const toRequestCode = (value: string, mode: TwoFactorCodeMode): string =>
  mode === 'app' ? value : compactRecoveryCode(value);

// Exact server messages from the 2FA error table.
const MESSAGES = {
  invalidCode: 'Invalid verification code',
  incorrectPassword: 'Incorrect password',
  codeShape: 'Enter the 6-digit code from your authenticator app or a recovery code',
  noSetup: 'No setup in progress or it has expired; start the setup again',
  notEnabled: 'Two-factor authentication is not enabled',
  alreadyEnabled: 'Two-factor authentication is already enabled',
  accountNotFound: 'Account not found',
  lockedPrefix: 'Too many incorrect codes',
} as const;

const GENERIC_RATE_LIMIT = 'Too many requests. Please try again in a minute.';

export type TwoFactorErrorKind =
  /** Wrong code on sign-in verify: clear input and retry with the same challenge. */
  | 'invalid_code'
  /** Challenge expired or already used: back to the password screen. */
  | 'challenge_expired'
  | 'incorrect_password'
  | 'restart_setup'
  | 'refresh_status'
  | 'account_not_found'
  /** 5 wrong codes: 2FA checks locked for 15 minutes. */
  | 'locked'
  | 'rate_limited'
  | 'unknown';

export interface TwoFactorErrorInfo {
  kind: TwoFactorErrorKind;
  message: string;
}

const fallbackMessage = (error: unknown): string =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.';

export const classifyTwoFactorError = (error: unknown): TwoFactorErrorInfo => {
  if (!(error instanceof ApiError)) return { kind: 'unknown', message: fallbackMessage(error) };

  const { statusCode, message } = error;
  // Branch on the English text; show `message`, which is in the client's language
  const english = error.englishMessage;

  switch (statusCode) {
    case 401:
      // Verify route only: anything other than a wrong code means the challenge is unusable.
      return english === MESSAGES.invalidCode
        ? { kind: 'invalid_code', message }
        : { kind: 'challenge_expired', message };
    case 429:
      return english.startsWith(MESSAGES.lockedPrefix)
        ? { kind: 'locked', message }
        : { kind: 'rate_limited', message: GENERIC_RATE_LIMIT };
    case 404:
      return { kind: 'account_not_found', message: message || MESSAGES.accountNotFound };
    case 409:
      return { kind: 'refresh_status', message };
    case 400:
      if (english === MESSAGES.incorrectPassword) return { kind: 'incorrect_password', message };
      if (english === MESSAGES.invalidCode || english === MESSAGES.codeShape) {
        return { kind: 'invalid_code', message };
      }
      if (english === MESSAGES.noSetup) return { kind: 'restart_setup', message };
      if (english === MESSAGES.notEnabled) return { kind: 'refresh_status', message };
      return { kind: 'unknown', message: fallbackMessage(error) };
    default:
      return { kind: 'unknown', message: fallbackMessage(error) };
  }
};

export const downloadRecoveryCodes = (
  codes: string[],
  t: ReturnType<typeof useT>,
  accountLabel?: string
): void => {
  const header = [
    t('twoFactor.fileTitle'),
    accountLabel ? t('twoFactor.fileAccount', { account: accountLabel }) : null,
    t('twoFactor.fileGenerated', { date: new Date().toISOString() }),
    '',
    t('twoFactor.fileNote'),
    '',
  ].filter((line): line is string => line !== null);

  const blob = new Blob([[...header, ...codes].join('\n') + '\n'], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'servixos-recovery-codes.txt';
  anchor.click();
  URL.revokeObjectURL(url);
};

export const AUTHENTICATOR_APPS = [
  'Google Authenticator',
  'Microsoft Authenticator',
  'Authy',
  '1Password',
] as const;

export const SECURITY_HREF = '/security';
/** Opens the setup dialog on arrival; used by the reminder banner. */
export const SECURITY_SETUP_HREF = `${SECURITY_HREF}?setup=1`;
