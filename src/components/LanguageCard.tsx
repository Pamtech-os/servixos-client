'use client';

import { Languages, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import { isLanguage, LANGUAGES } from '@/i18n/languages';
import { useChangeLanguageMutation } from '@/lib/server-state/hooks';

/** Per-client language picker: the whole portal switches as soon as one is chosen. */
const LanguageCard = () => {
  const { language, t } = useI18n();
  const changeLanguage = useChangeLanguageMutation();

  return (
    <Card className='border border-border'>
      <CardContent className='space-y-4 p-4 sm:p-6'>
        <div className='space-y-1'>
          <div className='flex items-center gap-2'>
            <Languages className='h-4 w-4 text-primary' />
            <h2 className='text-base font-semibold'>{t('language.title')}</h2>
          </div>
          <p className='text-sm text-muted-foreground'>{t('language.description')}</p>
        </div>
        <div className='max-w-xs space-y-2'>
          <Label htmlFor='portal-language'>{t('language.label')}</Label>
          <div className='flex items-center gap-2'>
            <Select
              value={language}
              onValueChange={(value) => {
                if (isLanguage(value) && value !== language) changeLanguage.mutate(value);
              }}
              disabled={changeLanguage.isPending}
            >
              <SelectTrigger id='portal-language'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((option) => (
                  // Each name in its own language, so anyone can find theirs
                  <SelectItem
                    key={option.code}
                    value={option.code}
                    lang={option.code}
                    dir={option.dir}
                  >
                    {option.nativeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {changeLanguage.isPending && (
              <Loader2 size={16} className='animate-spin text-muted-foreground' />
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default LanguageCard;
