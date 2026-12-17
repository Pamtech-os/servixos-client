'use client';

import { useT } from '@/i18n/I18nProvider';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, EyeOff, LogIn, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api/client-api';
import ForcePasswordChangeGate from '@/components/ForcePasswordChangeGate';
import TwoFactorChallengeForm, {
  type ActiveTwoFactorChallenge,
} from '@/components/two-factor/TwoFactorChallengeForm';
import servixLogo from '@/assets/servix-logo.png';
import ThemeToggle from '@/components/ThemeToggle';
import ModernSpinner from '@/components/ModernSpinner';

const Login = () => {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [mustChangePasswordGateOpen, setMustChangePasswordGateOpen] = useState(false);
  const [pendingNextPath, setPendingNextPath] = useState('/dashboard');
  const [loading, setLoading] = useState(false);
  // Held in component state only (never storage); dropped on verify, back, expiry or unmount.
  const [challenge, setChallenge] = useState<ActiveTwoFactorChallenge | null>(null);
  const router = useRouter();
  const { login } = useAuth();

  // Set after an email change, so the client signs in with the new address.
  useEffect(() => {
    const prefill = new URLSearchParams(window.location.search).get('email');
    if (prefill) setEmail(prefill);
  }, []);

  const validate = () => {
    const errs: typeof errors = {};
    if (!email) errs.email = t('auth.emailRequired');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = t('auth.emailInvalid');
    if (!password) errs.password = t('auth.passwordRequired');
    else if (password.length < 6) errs.password = t('auth.passwordMin6');
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const completeSignIn = (mustChangePassword: boolean) => {
    const nextPath =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') : null;
    // Reject protocol-relative URLs ("//evil.com") as well as absolute ones.
    const safeNextPath =
      nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';

    if (mustChangePassword) {
      setPendingNextPath(safeNextPath);
      setMustChangePasswordGateOpen(true);
      return;
    }

    router.push(safeNextPath);
  };

  const handleChallengeExpired = useCallback((message: string) => {
    setChallenge(null);
    setFormError(message);
  }, []);

  const handleChallengeBack = useCallback(() => {
    setChallenge(null);
    setFormError('');
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setFormError('');
    setLoading(true);

    try {
      const result = await login(email, password);

      if (result.status === 'two_factor_required') {
        setChallenge({
          challengeToken: result.challengeToken,
          expiresIn: result.expiresIn,
          methods: result.methods,
          expiresAt: Date.now() + result.expiresIn * 1000,
        });
        return;
      }

      completeSignIn(result.mustChangePassword);
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message || t('auth.signInFailed'));
      } else if (error instanceof Error) {
        setFormError(error.message);
      } else {
        setFormError(t('auth.signInFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className='relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4'>
      <ThemeToggle />
      {[...Array(5)].map((_, i) => (
        <motion.div
          key={i}
          className='pointer-events-none absolute rounded-full opacity-20 blur-3xl'
          style={{
            width: `${200 + i * 80}px`,
            height: `${200 + i * 80}px`,
            background: i % 2 === 0 ? 'hsl(217, 91%, 60%)' : 'hsl(270, 70%, 60%)',
          }}
          animate={{
            x: [0, 60 * (i % 2 === 0 ? 1 : -1), 0],
            y: [0, 40 * (i % 2 === 0 ? -1 : 1), 0],
            scale: [1, 1.2, 1],
          }}
          transition={{ duration: 6 + i * 2, repeat: Infinity, ease: 'easeInOut' }}
          initial={{ x: (i - 2) * 150, y: (i - 2) * 100 }}
        />
      ))}

      {[...Array(12)].map((_, i) => (
        <motion.div
          key={`spark-${i}`}
          className='pointer-events-none absolute h-1 w-1 rounded-full bg-primary'
          animate={{
            y: [0, -300],
            x: [0, (i % 2 === 0 ? 1 : -1) * (20 + i * 10)],
            opacity: [0, 1, 0],
            scale: [0, 1.5, 0],
          }}
          transition={{
            duration: 3 + i * 0.3,
            repeat: Infinity,
            delay: i * 0.4,
            ease: 'easeOut',
          }}
          style={{ left: `${10 + i * 7}%`, bottom: '0%' }}
        />
      ))}

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className='relative z-10 w-full max-w-md'
      >
        <div className='rounded-2xl border border-border bg-card/80 p-8 shadow-lg backdrop-blur-xl'>
          <motion.div
            className='mb-6 flex flex-col items-center gap-3'
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
          >
            <div className='relative'>
              <Image src={servixLogo} alt={t('auth.portal')} className='h-14 w-14' priority />
              <motion.div
                className='absolute -end-1 -top-1'
                animate={{ rotate: [0, 20, -20, 0], scale: [1, 1.2, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Sparkles className='h-5 w-5 text-accent' />
              </motion.div>
            </div>
            <h1 className='font-display text-2xl font-bold'>{t('auth.portal')}</h1>
            <p className='text-sm text-muted-foreground'>{t('auth.subtitle')}</p>
          </motion.div>

          {challenge ? (
            <TwoFactorChallengeForm
              challenge={challenge}
              onSuccess={({ mustChangePassword }) => {
                setChallenge(null);
                completeSignIn(mustChangePassword);
              }}
              onExpired={handleChallengeExpired}
              onBack={handleChallengeBack}
            />
          ) : (
            <form onSubmit={handleSubmit} className='space-y-5'>
              <div className='space-y-2'>
                <Label htmlFor='email'>{t('auth.email')}</Label>
                <Input
                  id='email'
                  type='email'
                  placeholder='you@example.com'
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={errors.email ? 'border-destructive' : ''}
                />
                {errors.email && <p className='text-xs text-destructive'>{errors.email}</p>}
              </div>

              <div className='space-y-2'>
                <Label htmlFor='password'>{t('auth.password')}</Label>
                <div className='relative'>
                  <Input
                    id='password'
                    type={showPassword ? 'text' : 'password'}
                    placeholder='••••••••'
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={errors.password ? 'border-destructive pe-10' : 'pe-10'}
                  />
                  <button
                    type='button'
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    className='absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && <p className='text-xs text-destructive'>{errors.password}</p>}
              </div>

              <div className='flex justify-end'>
                <Link href='/forgot-password' className='text-sm text-primary hover:underline'>
                  {t('auth.forgot')}
                </Link>
              </div>

              <motion.div whileTap={{ scale: 0.97 }}>
                <Button
                  type='submit'
                  className='gradient-bg w-full text-primary-foreground'
                  size='lg'
                  disabled={loading}
                >
                  {loading ? (
                    <ModernSpinner size='md' color='primary-foreground' />
                  ) : (
                    <>
                      <LogIn size={18} /> {t('auth.signIn')}
                    </>
                  )}
                </Button>
              </motion.div>

              {formError && <p className='text-center text-xs text-destructive'>{formError}</p>}
            </form>
          )}
        </div>
      </motion.div>

      <ForcePasswordChangeGate
        open={mustChangePasswordGateOpen}
        userEmail={email}
        onSuccess={() => {
          router.replace(pendingNextPath || '/dashboard');
        }}
      />
    </div>
  );
};

export default Login;
