import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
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

  useEffect(() => {
    document.title = t.signInTitle;
  }, [t.signInTitle]);

  const usernameError = touched.username && !username.trim() ? t.usernameRequired : null;
  const passwordError = touched.password && !password ? t.passwordRequired : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setTouched({ username: true, password: true });

    if (!username.trim() || !password) {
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
        // Uniform stealth message for invalid credentials and restricted/banned accounts
        setError(t.invalidCredentials);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackdrop variant="auth">
      <div className="auth-card auth-card-pad">
        <div className="mb-6">
          <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#F8FAFC]">
            <Lock className="h-[18px] w-[18px]" />
          </div>
          <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.signInTitle}</h1>
          <p className="auth-body mt-1.5 text-[#94A3B8]">{t.signInSubtitle}</p>
        </div>

        {state?.registeredUsername && !error && (
          <div className="fluid-caption mb-5 flex items-start gap-2.5 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3.5 py-2.5 text-slate-200">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
            <span>
              {t.accountCreatedPrefix}{' '}
              <strong dir="ltr" className="inline-block font-medium text-white">
                {state.registeredUsername}
              </strong>{' '}
              {t.accountCreatedSuffix}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="fluid-caption mb-5 flex items-start gap-2.5 rounded-lg border border-red-400/25 bg-red-500/[0.07] px-3.5 py-2.5 text-slate-100"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="fluid-caption mb-1.5 block font-medium text-[#94A3B8]"
            >
              {t.username}
            </label>
            <div className="relative">
              <User
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 start-3.5 z-10 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                aria-invalid={Boolean(usernameError)}
                aria-describedby={usernameError ? 'login-username-error' : undefined}
                value={username}
                onChange={e => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                onBlur={() => setTouched(prev => ({ ...prev, username: true }))}
                placeholder={t.usernamePlaceholder}
                className={`glass-input auth-input py-2.5 ps-10 pe-3.5 ${
                  usernameError ? 'glass-input-error' : ''
                }`}
                required
              />
            </div>
            {usernameError && (
              <p id="login-username-error" className="fluid-caption mt-1.5 text-red-400">
                {usernameError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="fluid-caption mb-1.5 block font-medium text-[#94A3B8]"
            >
              {t.password}
            </label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 start-3.5 z-10 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? 'login-password-error' : undefined}
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                onBlur={() => setTouched(prev => ({ ...prev, password: true }))}
                placeholder={t.passwordPlaceholder}
                className={`glass-input auth-input py-2.5 ps-10 pe-11 ${
                  passwordError ? 'glass-input-error' : ''
                }`}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? t.hidePassword : t.showPassword}
                className="absolute top-1/2 end-1.5 z-10 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:text-slate-100"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordError && (
              <p id="login-password-error" className="fluid-caption mt-1.5 text-red-400">
                {passwordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            aria-busy={submitting}
            className="auth-primary-btn mt-2 inline-flex w-full cursor-pointer items-center justify-center px-4"
          >
            {submitting ? t.signingIn : t.signInButton}
          </button>
        </form>

        <div className="fluid-caption mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          <Link
            to="/register"
            className="font-medium text-[#F8FAFC] transition-colors hover:text-slate-200"
          >
            {t.createAnAccount}
          </Link>

          <Link
            to="/admin-login"
            className="text-[#94A3B8] transition-colors hover:text-[#F8FAFC]"
          >
            {t.adminPortalLink}
          </Link>
        </div>
      </div>
    </AuthBackdrop>
  );
}
