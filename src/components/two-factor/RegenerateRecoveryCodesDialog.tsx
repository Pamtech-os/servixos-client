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
import ModernSpinner from '@/components/ModernSpinner';
import RecoveryCodesPanel from '@/components/two-factor/RecoveryCodesPanel';
import TwoFactorCodeField from '@/components/two-factor/TwoFactorCodeField';
import { useTwoFactorSettingsError } from '@/components/two-factor/useTwoFactorSettingsError';
import { useAuth } from '@/contexts/AuthContext';
import { useRegenerateRecoveryCodesMutation } from '@/lib/server-state/hooks';
import { validateTwoFactorCode } from '@/lib/two-factor';

interface RegenerateRecoveryCodesDialogProps {
  onClose: () => void;
}

const RegenerateRecoveryCodesDialog = ({ onClose }: RegenerateRecoveryCodesDialogProps) => {
  const { auth } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const regenerate = useRegenerateRecoveryCodesMutation();
  const handleSettingsError = useTwoFactorSettingsError(onClose);
  const showingCodes = recoveryCodes !== null;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (locked) return;

    const validationError = validateTwoFactorCode(code, 'app');
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    regenerate.mutate(code, {
      onSuccess: setRecoveryCodes,
      onError: (err) => {
        const info = handleSettingsError(err);
        if (!info) return;

        setCode('');
        setError(info.message);
        if (info.kind === 'locked') setLocked(true);
        if (info.kind === 'invalid_code') {
          requestAnimationFrame(() => codeInputRef.current?.focus());
        }
      },
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // New codes are shown once; only the Done button (after confirming) may close.
        if (!open && !showingCodes) onClose();
      }}
    >
      <DialogContent
        className='max-h-[90vh] max-w-md overflow-y-auto'
        hideCloseButton={showingCodes}
        onEscapeKeyDown={(event) => {
          if (showingCodes) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{showingCodes ? 'Your new recovery codes' : 'Get new recovery codes'}</DialogTitle>
          <DialogDescription>
            {showingCodes
              ? 'Your previous recovery codes no longer work.'
              : 'You’ll get a fresh set of 10 codes. Your current codes, used or not, stop working straight away.'}
          </DialogDescription>
        </DialogHeader>

        {showingCodes ? (
          <RecoveryCodesPanel
            codes={recoveryCodes}
            accountLabel={auth.userEmail}
            onDone={() => {
              toast.success('New recovery codes saved');
              onClose();
            }}
          />
        ) : (
          <form onSubmit={handleSubmit} className='space-y-4'>
            <p className='text-sm text-muted-foreground'>
              Open your authenticator app, find{' '}
              <span className='font-medium text-foreground'>Servix OS</span>, and enter the 6-digit
              code it shows.
            </p>
            <TwoFactorCodeField
              ref={codeInputRef}
              id='two-factor-regenerate-code'
              value={code}
              onChange={(value) => {
                setCode(value);
                if (error && !locked) setError('');
              }}
              mode='app'
              error={error}
              disabled={regenerate.isPending || locked}
              autoFocus
            />
            <Button
              type='submit'
              className='gradient-bg w-full text-primary-foreground'
              disabled={regenerate.isPending || locked}
            >
              {regenerate.isPending ? (
                <ModernSpinner size='sm' color='primary-foreground' />
              ) : (
                'Generate new codes'
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RegenerateRecoveryCodesDialog;
