'use client';

import { ShieldAlert } from 'lucide-react';
import ChangePasswordForm from '@/components/ChangePasswordForm';

interface ForcePasswordChangeGateProps {
  open: boolean;
  userEmail?: string;
  onSuccess?: () => void;
}

const ForcePasswordChangeGate = ({ open, userEmail, onSuccess }: ForcePasswordChangeGateProps) => {
  if (!open) return null;

  return (
    <div className='fixed inset-0 z-[120] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm'>
      <div className='w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl'>
        <div className='mb-6 space-y-2 text-center'>
          <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-600'>
            <ShieldAlert className='h-6 w-6' />
          </div>
          <h2 className='font-display text-xl font-bold'>Update Temporary Password</h2>
          <p className='text-sm text-muted-foreground'>
            For security, you must change your temporary password before continuing.
          </p>
          {userEmail && <p className='text-xs text-muted-foreground'>Signed in as {userEmail}</p>}
        </div>

        <ChangePasswordForm idPrefix='gate' fullWidthSubmit onSuccess={onSuccess} />
      </div>
    </div>
  );
};

export default ForcePasswordChangeGate;
