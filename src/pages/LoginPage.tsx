import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError(t.enterCredentialsError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginUser({ username: username.trim(), password });
      tokenStore.setUserToken(res.token);
      navigate('/home', { replace: true, state: { user: res.user } });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message === 'Invalid credentials' ? t.invalidCredentials : err.message);
      } else {
        setError(t.invalidCredentials);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="auth-card auth-card-pad">
        <DecoyAuthBrand className="mb-7" />

        <div className="mb-6">
          <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.signInTitle}</h1>
          <p className="auth-body mt-1.5 text-[#94A3B8]">{t.signInSubtitle}</p>
        </div>

        {state?.registeredUsername && !error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-[10px] border border-white/[0.09] bg-white/[0.035] px-3.5 py-2.5 text-xs text-slate-200">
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
            className="mb-5 flex items-start gap-2.5 rounded-[10px] border border-white/[0.1] bg-white/[0.035] px-3.5 py-2.5 text-xs text-slate-200"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.username}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder={t.usernamePlaceholder}
                className="glass-input auth-input py-2.5 ps-10 pe-3.5"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                className="glass-input auth-input py-2.5 ps-10 pe-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? t.hidePassword : t.showPassword}
                className="absolute top-1/2 end-3 -translate-y-1/2 cursor-pointer text-slate-500 transition-colors hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="auth-primary-btn mt-2 inline-flex w-full cursor-pointer items-center justify-center px-4"
          >
            {submitting ? t.signingIn : t.signInButton}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-5 text-xs">
          <Link
            to="/register"
            className="font-medium text-slate-300 transition-colors hover:text-white"
          >
            {t.createAnAccount}
          </Link>

          <Link
            to="/admin-login"
            className="text-slate-400 transition-colors hover:text-slate-100"
          >
            {t.adminConsole}
          </Link>
        </div>
      </div>
    </AuthBackdrop>
  );
}
