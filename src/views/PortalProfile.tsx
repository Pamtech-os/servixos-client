'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { BadgeCheck, Building2, Clock, Save, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import ChangeEmailDialog from '@/components/ChangeEmailDialog';
import ChangePasswordForm from '@/components/ChangePasswordForm';
import LanguageCard from '@/components/LanguageCard';
import DesktopNotificationsCard from '@/components/DesktopNotificationsCard';
import ModernSpinner from '@/components/ModernSpinner';
import PhoneInput from '@/components/PhoneInput';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n/I18nProvider';
import { ApiError } from '@/lib/api/client-api';
import type { PortalProfile, PortalProfileUpdateInput } from '@/lib/api/portal-api';
import {
  composePhone,
  guessPhoneCountry,
  parsePhone,
  validatePhone,
  type PhoneParts,
} from '@/lib/phone';
import { usePortalProfileQuery, useUpdatePortalProfileMutation } from '@/lib/server-state/hooks';

type FieldName = 'firstName' | 'lastName' | 'phone';
type FieldErrors = Partial<Record<FieldName | 'form', string>>;

interface FormValues {
  firstName: string;
  lastName: string;
  phone: PhoneParts;
}

const toFormValues = (profile: PortalProfile): FormValues => ({
  firstName: profile.firstName,
  lastName: profile.lastName,
  phone: parsePhone(profile.phone, guessPhoneCountry()),
});

/** Only the fields that differ from the saved profile; an empty object means nothing to save. */
const buildChanges = (values: FormValues, profile: PortalProfile): PortalProfileUpdateInput => {
  const changes: PortalProfileUpdateInput = {};
  const firstName = values.firstName.trim();
  const lastName = values.lastName.trim();
  const phone = composePhone(values.phone);

  if (firstName !== profile.firstName) changes.firstName = firstName;
  if (lastName !== profile.lastName) changes.lastName = lastName;
  if (phone !== profile.phone) changes.phone = phone;
  return changes;
};

const validate = (values: FormValues, t: ReturnType<typeof useT>): FieldErrors => {
  const errors: FieldErrors = {};
  if (!values.firstName.trim()) errors.firstName = t('profileForm.firstNameEmpty');
  const phoneError = validatePhone(values.phone);
  if (phoneError) errors.phone = t(phoneError);
  return errors;
};

/** Routes each server validation message to the field it is about, falling back to the form. */
const mapServerErrors = (
  messages: string[],
  englishMessages: string[],
  sent: PortalProfileUpdateInput
): FieldErrors => {
  const errors: FieldErrors = {};
  const sentNames = (['firstName', 'lastName'] as const).filter((field) => field in sent);

  const fieldFor = (message: string): FieldName | null => {
    const lower = message.toLowerCase();
    if (lower.includes('first name') || lower.includes('firstname')) return 'firstName';
    if (lower.includes('last name') || lower.includes('lastname')) return 'lastName';
    if (lower.includes('phone')) return 'phone';
    // A generic "Name …" message is only attributable when one name field was sent.
    if (lower.includes('name') && sentNames.length === 1) return sentNames[0];
    return null;
  };

  // Matched on the English text, shown in the client's language
  for (const [i, message] of messages.entries()) {
    const key = fieldFor(englishMessages[i] ?? message) ?? 'form';
    errors[key] = errors[key] ? `${errors[key]}. ${message}` : message;
  }
  return errors;
};

const getInitials = (profile: PortalProfile): string =>
  ((profile.firstName[0] ?? '') + (profile.lastName[0] ?? '')).toUpperCase() ||
  profile.email.slice(0, 2).toUpperCase();

const FieldError = ({ id, message }: { id: string; message?: string }) =>
  message ? (
    <p id={id} className='text-xs text-destructive'>
      {message}
    </p>
  ) : null;

const ProfileDetailsForm = ({ profile }: { profile: PortalProfile }) => {
  const t = useT();
  const router = useRouter();
  const { applyProfileUpdate, logout } = useAuth();
  const updateProfile = useUpdatePortalProfileMutation();
  const [values, setValues] = useState<FormValues>(() => toFormValues(profile));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [changingEmail, setChangingEmail] = useState(false);

  const changes = buildChanges(values, profile);
  const isDirty = Object.keys(changes).length > 0;
  const saving = updateProfile.isPending;

  const setField = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      previous[field] || previous.form
        ? { ...previous, [field]: undefined, form: undefined }
        : previous
    );
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty || saving) return;

    const clientErrors = validate(values, t);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setErrors({});
    try {
      const updated = await updateProfile.mutateAsync(changes);
      setValues(toFormValues(updated));
      applyProfileUpdate({ name: updated.fullName || updated.email, phone: updated.phone });
      toast.success(t('profileForm.updated'));
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401) {
        toast.error(t('profileForm.sessionExpired'));
        await logout();
        router.replace('/login?next=%2Fprofile');
        return;
      }
      if (error instanceof ApiError && error.statusCode === 400) {
        setErrors(mapServerErrors(error.messages, error.englishMessages, changes));
        return;
      }
      setErrors({
        form: error instanceof Error ? error.message : t('profileForm.updateFailed'),
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className='space-y-4' noValidate>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-2'>
          <Label htmlFor='profile-first-name'>{t('profileForm.firstName')}</Label>
          <Input
            id='profile-first-name'
            value={values.firstName}
            onChange={(event) => setField('firstName', event.target.value)}
            autoComplete='given-name'
            disabled={saving}
            aria-invalid={Boolean(errors.firstName) || undefined}
            aria-describedby={errors.firstName ? 'profile-first-name-error' : undefined}
            className={errors.firstName ? 'border-destructive' : ''}
          />
          <FieldError id='profile-first-name-error' message={errors.firstName} />
        </div>

        <div className='space-y-2'>
          <Label htmlFor='profile-last-name'>{t('profileForm.lastName')}</Label>
          <Input
            id='profile-last-name'
            value={values.lastName}
            onChange={(event) => setField('lastName', event.target.value)}
            autoComplete='family-name'
            disabled={saving}
            aria-invalid={Boolean(errors.lastName) || undefined}
            aria-describedby={errors.lastName ? 'profile-last-name-error' : undefined}
            className={errors.lastName ? 'border-destructive' : ''}
          />
          <FieldError id='profile-last-name-error' message={errors.lastName} />
        </div>
      </div>

      <div className='space-y-2'>
        <Label htmlFor='profile-email'>{t('profileForm.email')}</Label>
        <div className='flex gap-2'>
          <Input
            id='profile-email'
            value={profile.email}
            readOnly
            disabled
            aria-describedby='profile-email-hint'
          />
          <Button
            type='button'
            variant='outline'
            className='shrink-0'
            disabled={saving}
            onClick={() => setChangingEmail(true)}
          >
            {t('profileForm.change')}
          </Button>
        </div>
        <p id='profile-email-hint' className='text-xs text-muted-foreground'>
          {t('profileForm.emailHint')}
        </p>
        {changingEmail && (
          <ChangeEmailDialog currentEmail={profile.email} onClose={() => setChangingEmail(false)} />
        )}
      </div>

      <div className='space-y-2'>
        <Label htmlFor='profile-phone'>{t('profileForm.phone')}</Label>
        <PhoneInput
          id='profile-phone'
          value={values.phone}
          onChange={(phone) => setField('phone', phone)}
          invalid={Boolean(errors.phone)}
          disabled={saving}
          describedBy={errors.phone ? 'profile-phone-error' : 'profile-phone-hint'}
        />
        {errors.phone ? (
          <FieldError id='profile-phone-error' message={errors.phone} />
        ) : (
          <p id='profile-phone-hint' className='text-xs text-muted-foreground'>
            {t('profileForm.phoneHint')}
          </p>
        )}
      </div>

      {errors.form && <p className='text-xs text-destructive'>{errors.form}</p>}

      <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
        <Button
          type='button'
          variant='outline'
          disabled={!isDirty || saving}
          onClick={() => {
            setValues(toFormValues(profile));
            setErrors({});
          }}
        >
          {t('profileForm.discard')}
        </Button>
        <Button
          type='submit'
          className='gradient-bg text-primary-foreground'
          disabled={!isDirty || saving}
        >
          {saving ? (
            <ModernSpinner size='md' color='primary-foreground' />
          ) : (
            <>
              <Save size={16} /> {t('profileForm.save')}
            </>
          )}
        </Button>
      </div>
    </form>
  );
};

const ProfileSummary = ({ profile }: { profile: PortalProfile }) => {
  const t = useT();
  return (
    <div className='flex flex-col gap-4 sm:flex-row sm:items-center'>
      <div className='flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-secondary text-lg font-bold text-primary-foreground'>
        {getInitials(profile)}
      </div>
      <div className='min-w-0 space-y-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <p className='truncate text-base font-semibold sm:text-lg'>
            {profile.fullName || profile.email}
          </p>
          {profile.isEmailVerified && (
            <Badge
              variant='outline'
              className='gap-1 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
            >
              <BadgeCheck className='h-3 w-3' /> {t('profileForm.verified')}
            </Badge>
          )}
        </div>
        <dl className='space-y-0.5 text-sm text-muted-foreground'>
          {profile.serviceProvider.businessName && (
            <div className='flex items-center gap-1.5'>
              <Building2 className='h-3.5 w-3.5 shrink-0' />
              <dt>{t('profileForm.provider')}</dt>
              <dd className='truncate font-medium text-foreground'>
                {profile.serviceProvider.businessName}
              </dd>
            </div>
          )}
          {profile.lastLoginAt && (
            <div className='flex items-center gap-1.5'>
              <Clock className='h-3.5 w-3.5 shrink-0' />
              <dt>{t('profileForm.lastSignIn')}</dt>
              <dd>{profile.lastLoginAt}</dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
};

const fadeIn = (delay: number) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.4 },
});

const PortalProfileView = () => {
  const { data: profile, isPending, isError, refetch, isFetching } = usePortalProfileQuery();
  const t = useT();

  return (
    <div className='space-y-5 sm:space-y-6'>
      <motion.div {...fadeIn(0)}>
        <h1 className='text-xl font-bold sm:text-2xl'>{t('profile.title')}</h1>
        <p className='text-sm text-muted-foreground sm:text-base'>{t('profile.subtitle')}</p>
      </motion.div>

      <div className='max-w-2xl space-y-5'>
        <motion.div {...fadeIn(0.1)}>
          <Card className='border border-border'>
            <CardContent className='space-y-6 p-4 sm:p-6'>
              {isPending ? (
                <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                  <ModernSpinner size='sm' color='primary' /> {t('profile.loading')}
                </div>
              ) : isError ? (
                <div className='flex flex-wrap items-center gap-3 text-sm'>
                  <p className='text-destructive'>{t('profile.loadFailed')}</p>
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => void refetch()}
                    disabled={isFetching}
                  >
                    {t('common.tryAgain')}
                  </Button>
                </div>
              ) : (
                <>
                  <ProfileSummary profile={profile} />
                  <div className='space-y-4 border-t border-border pt-5'>
                    <div className='flex items-center gap-2'>
                      <UserRound className='h-4 w-4 text-primary' />
                      <h2 className='text-base font-semibold'>{t('profile.personalDetails')}</h2>
                    </div>
                    <ProfileDetailsForm key={profile.id} profile={profile} />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeIn(0.2)}>
          <Card className='border border-border'>
            <CardContent className='space-y-4 p-4 sm:p-6'>
              <div className='space-y-1'>
                <h2 className='text-base font-semibold'>{t('profile.changePassword')}</h2>
                <p className='text-sm text-muted-foreground'>
                  {t('profile.changePasswordDescription')}
                </p>
              </div>
              <ChangePasswordForm
                idPrefix='profile'
                onSuccess={() => toast.success(t('profile.passwordUpdated'))}
              />
            </CardContent>
          </Card>
        </motion.div>

        <motion.div {...fadeIn(0.3)}>
          <LanguageCard />
        </motion.div>

        <motion.div {...fadeIn(0.4)}>
          <DesktopNotificationsCard />
        </motion.div>
      </div>
    </div>
  );
};

export default PortalProfileView;
