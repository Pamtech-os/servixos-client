'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';

import { useT } from '@/i18n/I18nProvider';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<typeof Input>, 'type'>
>(({ className, ...props }, ref) => {
  const t = useT();
  const [visible, setVisible] = React.useState(false);

  return (
    <div className='relative'>
      <Input
        {...props}
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={cn('pe-10', className)}
      />
      <button
        type='button'
        onClick={() => setVisible((previous) => !previous)}
        aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
        className='absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };
