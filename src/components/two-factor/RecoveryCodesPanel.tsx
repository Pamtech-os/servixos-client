'use client';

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
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const checkboxId = useId();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
      toast.success('Recovery codes copied');
    } catch {
      toast.error('Could not copy. Select the codes and copy them manually.');
    }
  };

  return (
    <div className='space-y-4'>
      <div className='space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400'>
        <p className='font-medium'>This is the only time you’ll see these codes.</p>
        <ul className='list-disc space-y-0.5 pl-4'>
          <li>Each code works once, in place of the code from your app.</li>
          <li>Keep them somewhere safe that isn’t your phone, such as a password manager or a printed copy.</li>
          <li>Running low? Generate a new set any time from this Security page.</li>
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
          {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button
          type='button'
          variant='outline'
          className='flex-1'
          onClick={() => downloadRecoveryCodes(codes, accountLabel)}
        >
          <Download /> Download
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
        I&apos;ve saved these codes
      </label>

      <Button
        type='button'
        className='gradient-bg w-full text-primary-foreground'
        disabled={!saved}
        onClick={onDone}
      >
        Done
      </Button>
    </div>
  );
};

export default RecoveryCodesPanel;
