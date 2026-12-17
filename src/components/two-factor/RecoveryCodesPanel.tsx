'use client';

import { useT } from '@/i18n/I18nProvider';
import { useId, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { downloadRecoveryCodes } from '@/lib/two-factor';

interface RecoveryCodesPanelProps {
  codes: string[];
  accountLabel?: string;
  onDone: () => void;
}

const RecoveryCodesPanel = ({ codes, accountLabel, onDone }: RecoveryCodesPanelProps) => {
  const t = useT();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const checkboxId = useId();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      toast.success(t('twoFactor.codesCopied'));
    } catch {
      toast.error(t('twoFactor.copyCodesFailed'));
    }
  };

  return (
    <div className='space-y-4'>
      <div className='space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
        <p className='font-medium'>{t('twoFactor.onlyTime')}</p>
        <ul className='list-disc space-y-0.5 ps-4'>
          <li>{t('twoFactor.worksOnce')}</li>
          <li>{t('twoFactor.keepSafe')}</li>
          <li>{t('twoFactor.runningLow')}</li>
        </ul>
      </div>

      <ul className='grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-4 font-mono text-sm'>
        {codes.map((code) => (
          <li key={code} className='select-all text-center tracking-wider'>
            {code}
          </li>
        ))}
      </ul>

      <div className='flex gap-2'>
        <Button type='button' variant='outline' className='flex-1' onClick={() => void handleCopy()}>
          {copied ? <Check /> : <Copy />} {copied ? t('twoFactor.copied') : t('twoFactor.copy')}
        </Button>
        <Button
          type='button'
          variant='outline'
          className='flex-1'
          onClick={() => downloadRecoveryCodes(codes, t, accountLabel)}
        >
          <Download /> {t('twoFactor.download')}
        </Button>
      </div>

      <label htmlFor={checkboxId} className='flex cursor-pointer items-center gap-2 text-sm'>
        <input
          id={checkboxId}
          type='checkbox'
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
          className='h-4 w-4 rounded border-input accent-primary'
        />
        {t('twoFactor.savedCodes')}
      </label>

      <Button
        type='button'
        className='gradient-bg w-full text-primary-foreground'
        disabled={!saved}
        onClick={onDone}
      >
        {t('twoFactor.done')}
      </Button>
    </div>
  );
};

export default RecoveryCodesPanel;
