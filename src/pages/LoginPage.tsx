import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { FLUID_EASE, FluidItem, FluidPage } from '@/components/MotionPrimitives';
import { useLanguage } from '@/i18n';
import { ApiError, loginUser, tokenStore } from '@/lib/api';

interface LocationState {
  registeredUsername?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const state = (location.state as LocationState | null) ?? null;

  const [username, setUsername] = useState(state?.registeredUsername ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  useEffect(() => {
    document.title = t.signInTitle;
  }, [t.signInTitle]);

  const usernameError = touched.username && !username.trim() ? t.usernameRequired : null;
  const passwordError = touched.password && !password ? t.passwordRequired : null;

  const triggerShake = () => setShakeCount(prev => prev + 1);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setTouched({ username: true, password: true });

    if (!username.trim() || !password) {
      triggerShake();
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginUser({ username: username.trim(), password });
      tokenStore.setUserToken(res.token);
      navigate('/home', { replace: true, state: { user: res.user } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setError(t.serverUnreachable);
      } else {
        // Uniform stealth message & identical micro-shake for wrong passwords and honeyword traps
        setError(t.invalidCredentials);
      }
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FluidPage>
      <AuthBackdrop variant="auth">
        <div
          key={shakeCount > 0 ? `login-shake-${shakeCount}` : 'login-steady'}
          className={`auth-card auth-card-pad ${shakeCount > 0 ? 'is-shaking' : ''}`}
        >
          <div className="mb-6">
            <FluidItem delay={0.03}>
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-[11px] border border-[#C084FC]/35 bg-[#A855F7]/[0.14] text-[#C084FC]">
                <Lock className="h-[18px] w-[18px]" />
              </div>
            </FluidItem>
            <FluidItem delay={0.08}>
              <h1 className="auth-heading font-semibold text-white">{t.signInTitle}</h1>
            </FluidItem>
            <FluidItem delay={0.13}>
              <p className="auth-body mt-1.5 text-[#CBD5E1]">{t.signInSubtitle}</p>
            </FluidItem>
          </div>

          <AnimatePresence initial={false}>
            {state?.registeredUsername && !error && (
              <motion.div
                key="registered-banner"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: FLUID_EASE }}
                className="fluid-caption mb-5 flex items-start gap-2.5 rounded-lg border border-[#C084FC]/35 bg-[#A855F7]/[0.12] px-3.5 py-2.5 text-[#F8FAFC]"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C084FC]" />
                <span>
                  {t.accountCreatedPrefix}{' '}
                  <strong dir="ltr" className="inline-block font-semibold text-white">
                    {state.registeredUsername}
                  </strong>{' '}
                  {t.accountCreatedSuffix}
                </span>
              </motion.div>
            )}

            {error && (
              <motion.div
                key={`err-${shakeCount}`}
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: FLUID_EASE }}
                className="fluid-caption mb-5 flex items-start gap-2.5 rounded-lg border border-[#F87171]/50 bg-[#EF4444]/[0.14] px-3.5 py-2.5 text-white"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F87171]" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <FluidItem delay={0.17}>
              <label
                htmlFor="login-username"
                className="fluid-caption mb-1.5 block font-medium text-[#E2E8F0]"
              >
                {t.username}
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 start-3.5 z-10 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  aria-invalid={Boolean(usernameError || error)}
                  aria-describedby={usernameError ? 'login-username-error' : undefined}
                  value={username}
                  onChange={e => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  onBlur={() => setTouched(prev => ({ ...prev, username: true }))}
                  placeholder={t.usernamePlaceholder}
                  className={`glass-input auth-input py-2.5 ps-10 pe-3.5 ${
                    usernameError || error ? 'glass-input-error' : ''
                  }`}
                  required
                />
              </div>
              {usernameError && (
                <p id="login-username-error" className="fluid-caption mt-1.5 text-[#F87171]">
                  {usernameError}
                </p>
              )}
            </FluidItem>

            <FluidItem delay={0.22}>
              <label
                htmlFor="login-password"
                className="fluid-caption mb-1.5 block font-medium text-[#E2E8F0]"
              >
                {t.password}
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 start-3.5 z-10 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-invalid={Boolean(passwordError || error)}
                  aria-describedby={passwordError ? 'login-password-error' : undefined}
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  onBlur={() => setTouched(prev => ({ ...prev, password: true }))}
                  placeholder={t.passwordPlaceholder}
                  className={`glass-input auth-input py-2.5 ps-10 pe-11 ${
                    passwordError || error ? 'glass-input-error' : ''
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? t.hidePassword : t.showPassword}
                  className="absolute top-1/2 end-1.5 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <span className="icon-swap" data-shown={String(showPassword)}>
                    <Eye aria-hidden="true" className="ic-show h-4 w-4" />
                    <EyeOff aria-hidden="true" className="ic-hide h-4 w-4" />
                  </span>
                </button>
              </div>
              {passwordError && (
                <p id="login-password-error" className="fluid-caption mt-1.5 text-[#F87171]">
                  {passwordError}
                </p>
              )}
            </FluidItem>

            <FluidItem delay={0.27}>
              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="auth-primary-btn mt-2 inline-flex w-full cursor-pointer items-center justify-center px-4"
              >
                <span>{submitting ? t.signingIn : t.signInButton}</span>
                {submitting && (
                  <span className="cta-progress-track" aria-hidden="true">
                    <span className="cta-progress-fill" />
                  </span>
                )}
              </button>
            </FluidItem>
          </form>

          <FluidItem
            delay={0.31}
            className="fluid-caption mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.11] pt-4"
          >
            <Link
              to="/register"
              className="font-medium text-white transition-colors hover:text-[#C084FC]"
            >
              {t.createAnAccount}
            </Link>

            <Link
              to="/admin-login"
              className="text-[#CBD5E1] transition-colors hover:text-white"
            >
              {t.adminPortalLink}
            </Link>
          </FluidItem>
        </div>
      </AuthBackdrop>
    </FluidPage>
  );
}
