'use client';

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
  submitLabel = 'Update Password',
  fullWidthSubmit = false,
  onSuccess,
}: ChangePasswordFormProps) => {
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
      nextErrors.currentPassword = 'Current password is required';
    }

    if (!newPassword) {
      nextErrors.newPassword = 'New password is required';
    } else if (newPassword.length < 10) {
      nextErrors.newPassword = 'Password must be at least 10 characters';
    } else if (!/[A-Z]/.test(newPassword)) {
      nextErrors.newPassword = 'Password must include at least one uppercase letter';
    } else if (!/\d/.test(newPassword)) {
      nextErrors.newPassword = 'Password must include at least one digit';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password';
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    if (currentPassword && newPassword && currentPassword === newPassword) {
      nextErrors.newPassword = 'New password must be different from current password';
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
          form: error.message || 'Unable to update password. Please try again.',
        }));
      } else if (error instanceof Error) {
        setErrors((previous) => ({ ...previous, form: error.message }));
      } else {
        setErrors((previous) => ({
          ...previous,
          form: 'Unable to update password. Please try again.',
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <div className='space-y-2'>
        <Label htmlFor={`${idPrefix}-current-password`}>Current Password</Label>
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
        <Label htmlFor={`${idPrefix}-new-password`}>New Password</Label>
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
        <Label htmlFor={`${idPrefix}-confirm-password`}>Confirm New Password</Label>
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
            <KeyRound size={16} /> {submitLabel}
          </>
        )}
      </Button>
    </form>
  );
};

export default ChangePasswordForm;
