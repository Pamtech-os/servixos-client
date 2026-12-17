'use client';

import { useT } from '@/i18n/I18nProvider';
import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ModernSpinner from '@/components/ModernSpinner';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/client-api';
import { cn } from '@/lib/utils';

interface ChangePasswordFormProps {
  /** Keeps input ids unique when more than one form can be mounted. */
  idPrefix: string;
  submitLabel?: string;
  fullWidthSubmit?: boolean;
  onSuccess?: () => void;
}

const ChangePasswordForm = ({
  idPrefix,
  submitLabel,
  fullWidthSubmit = false,
  onSuccess,
}: ChangePasswordFormProps) => {
  const t = useT();
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
    form?: string;
  }>({});
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const nextErrors: typeof errors = {};

    if (!currentPassword) {
      nextErrors.currentPassword = t('password.currentRequired');
    }

    if (!newPassword) {
      nextErrors.newPassword = t('password.newRequired');
    } else if (newPassword.length < 10) {
      nextErrors.newPassword = t('password.min10');
    } else if (!/[A-Z]/.test(newPassword)) {
      nextErrors.newPassword = t('password.upper');
    } else if (!/\d/.test(newPassword)) {
      nextErrors.newPassword = t('password.digit');
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = t('password.confirmRequired');
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = t('password.mismatch');
    }

    if (currentPassword && newPassword && currentPassword === newPassword) {
      nextErrors.newPassword = t('password.different');
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    setErrors((previous) => ({ ...previous, form: undefined }));

    try {
      await changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrors({});
      onSuccess?.();
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors((previous) => ({
          ...previous,
          form: error.message || t('password.updateFailed'),
        }));
      } else if (error instanceof Error) {
        setErrors((previous) => ({ ...previous, form: error.message }));
      } else {
        setErrors((previous) => ({
          ...previous,
          form: t('password.updateFailed'),
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <div className='space-y-2'>
        <Label htmlFor={`${idPrefix}-current-password`}>{t('password.current')}</Label>
        <Input
          id={`${idPrefix}-current-password`}
          type='password'
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className={errors.currentPassword ? 'border-destructive' : ''}
          autoComplete='current-password'
        />
        {errors.currentPassword && (
          <p className='text-xs text-destructive'>{errors.currentPassword}</p>
        )}
      </div>

      <div className='space-y-2'>
        <Label htmlFor={`${idPrefix}-new-password`}>{t('password.new')}</Label>
        <Input
          id={`${idPrefix}-new-password`}
          type='password'
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className={errors.newPassword ? 'border-destructive' : ''}
          autoComplete='new-password'
        />
        {errors.newPassword && <p className='text-xs text-destructive'>{errors.newPassword}</p>}
      </div>

      <div className='space-y-2'>
        <Label htmlFor={`${idPrefix}-confirm-password`}>{t('password.confirm')}</Label>
        <Input
          id={`${idPrefix}-confirm-password`}
          type='password'
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          className={errors.confirmPassword ? 'border-destructive' : ''}
          autoComplete='new-password'
        />
        {errors.confirmPassword && (
          <p className='text-xs text-destructive'>{errors.confirmPassword}</p>
        )}
      </div>

      {errors.form && (
        <p className={cn('text-xs text-destructive', fullWidthSubmit && 'text-center')}>
          {errors.form}
        </p>
      )}

      <Button
        type='submit'
        className={cn(
          'gradient-bg text-primary-foreground',
          fullWidthSubmit ? 'w-full' : 'w-full sm:w-auto'
        )}
        disabled={loading}
      >
        {loading ? (
          <ModernSpinner size='md' color='primary-foreground' />
        ) : (
          <>
            <KeyRound size={16} /> {submitLabel ?? t('password.update')}
          </>
        )}
      </Button>
    </form>
  );
};

export default ChangePasswordForm;
