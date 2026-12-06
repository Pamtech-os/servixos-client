'use client';

import { useRef, useState } from 'react';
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
import TwoFactorCodeField from '@/components/two-factor/TwoFactorCodeField';
import { useTwoFactorSettingsError } from '@/components/two-factor/useTwoFactorSettingsError';
import { useDisableTwoFactorMutation } from '@/lib/server-state/hooks';
import { toRequestCode, validateTwoFactorCode, type TwoFactorCodeMode } from '@/lib/two-factor';

interface DisableTwoFactorDialogProps {
  onClose: () => void;
}

type FieldErrors = { password?: string; code?: string; form?: string };

const DisableTwoFactorDialog = ({ onClose }: DisableTwoFactorDialogProps) => {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<TwoFactorCodeMode>('app');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [locked, setLocked] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const disable = useDisableTwoFactorMutation();
  const handleSettingsError = useTwoFactorSettingsError(onClose);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (locked) return;

    const nextErrors: FieldErrors = {};
    if (!password) nextErrors.password = 'Password is required';
    const codeError = validateTwoFactorCode(code, mode);
    if (codeError) nextErrors.code = codeError;
    if (nextErrors.password || nextErrors.code) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    disable.mutate(
      { password, code: toRequestCode(code, mode) },
      {
        onSuccess: () => {
          toast.success('Two-factor authentication is off');
          onClose();
        },
        onError: (error) => {
          const info = handleSettingsError(error);
          if (!info) return;

          switch (info.kind) {
            case 'incorrect_password':
              setErrors({ password: info.message });
              return;
            case 'locked':
              setLocked(true);
              setCode('');
              setErrors({ code: info.message });
              return;
            case 'invalid_code':
              setCode('');
              setErrors({ code: info.message });
              requestAnimationFrame(() => codeInputRef.current?.focus());
              return;
            default:
              setErrors({ form: info.message });
          }
        },
      }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className='max-w-md'>
        <DialogHeader>
          <DialogTitle>Turn off two-factor authentication</DialogTitle>
          <DialogDescription>
            To confirm, enter your password and the 6-digit code from your authenticator app.
          </DialogDescription>
        </DialogHeader>

        <div className='rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
          Once it’s off, your password alone will protect your account. You can turn two-factor
          authentication back on at any time.
        </div>

        <form onSubmit={handleSubmit} className='space-y-4'>
          <div className='space-y-2'>
            <Label htmlFor='two-factor-disable-password'>Current password</Label>
            <Input
              id='two-factor-disable-password'
              type='password'
              autoComplete='current-password'
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={errors.password ? 'border-destructive' : ''}
            />
            {errors.password && <p className='text-xs text-destructive'>{errors.password}</p>}
          </div>

          <TwoFactorCodeField
            ref={codeInputRef}
            id='two-factor-disable-code'
            value={code}
            onChange={setCode}
            mode={mode}
            onModeChange={(nextMode) => {
              setMode(nextMode);
              setCode('');
              setErrors((previous) => ({ ...previous, code: locked ? previous.code : undefined }));
            }}
            error={errors.code}
            disabled={disable.isPending || locked}
          />

          {mode === 'app' && (
            <p className='text-xs text-muted-foreground'>
              Lost your phone? Choose “Use a recovery code” above and enter one of your saved codes.
            </p>
          )}

          {errors.form && <p className='text-xs text-destructive'>{errors.form}</p>}

          <Button type='submit' variant='destructive' className='w-full' disabled={disable.isPending || locked}>
            {disable.isPending ? <ModernSpinner size='sm' color='primary-foreground' /> : 'Turn off'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DisableTwoFactorDialog;
