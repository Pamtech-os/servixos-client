'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { memo, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { getDialCode, getPhoneCountries, type PhoneParts } from '@/lib/phone';

interface PhoneInputProps {
  id: string;
  value: PhoneParts;
  onChange: (value: PhoneParts) => void;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}

const PhoneInput = ({ id, value, onChange, invalid, disabled, describedBy }: PhoneInputProps) => {
  const { t, language } = useI18n();
  const regionNames = useMemo(() => new Intl.DisplayNames([language], { type: 'region' }), [language]);
  const countries = getPhoneCountries();
  const selected = countries.find((country) => country.iso === value.country);

  return (
    <div className='flex gap-2'>
      <Select
        value={value.country}
        onValueChange={(country) => onChange({ ...value, country })}
        disabled={disabled}
      >
        <SelectTrigger
          aria-label={t('phone.countryCode')}
          className={cn('w-[7.5rem] shrink-0', invalid && 'border-destructive')}
        >
          <SelectValue>
            {selected ? `${selected.flag} +${selected.dialCode}` : `+${getDialCode(value.country)}`}
          </SelectValue>
        </SelectTrigger>
        <SelectContent className='max-h-72'>
          {countries.map((country) => (
            <SelectItem key={country.iso} value={country.iso}>
              <span className='me-2'>{country.flag}</span>
              {regionNames.of(country.iso) ?? country.name}
              <span className='ms-1.5 text-muted-foreground'>+{country.dialCode}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        id={id}
        type='tel'
        inputMode='tel'
        autoComplete='tel-national'
        placeholder={t('phone.number')}
        value={value.national}
        onChange={(event) =>
          onChange({ ...value, national: event.target.value.replace(/[^\d\s()-]/g, '') })
        }
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn('min-w-0 flex-1', invalid && 'border-destructive')}
      />
    </div>
  );
};

export default memo(PhoneInput);
