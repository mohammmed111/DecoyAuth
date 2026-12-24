import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { useLanguage } from '@/i18n';
import { adminLogin, ApiError, tokenStore } from '@/lib/api';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { isRtl, t } = useLanguage();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${t.brand} — ${t.securityConsole}`;
  }, [t.brand, t.securityConsole]);

  if (tokenStore.getAdminToken()) {
    return <Navigate to="/dashboard" replace />;
  }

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
      const res = await adminLogin({ username: username.trim(), password });
      tokenStore.setAdminToken(res.token);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        setError(t.serverUnreachable);
      } else {
        setError(
          err instanceof ApiError && err.message !== 'Invalid administrator credentials'
            ? err.message
            : t.invalidAdminCredentials
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      footer={
        <div className="fluid-caption flex items-center justify-between gap-3">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-medium text-[#F8FAFC] transition-colors hover:text-slate-200"
          >
            {isRtl ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{t.userSignInLink}</span>
          </Link>
        </div>
      }
    >
      <div className="mb-6">
        <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.consoleSignInTitle}</h1>
        <p className="auth-body mt-1.5 text-[#94A3B8]">{t.consoleSignInSubtitle}</p>
      </div>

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
            htmlFor="admin-user"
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
              id="admin-user"
              type="text"
              dir="ltr"
              autoComplete="username"
              aria-invalid={Boolean(usernameError)}
              aria-describedby={usernameError ? 'admin-user-error' : undefined}
              value={username}
              onChange={e => {
                setUsername(e.target.value);
                if (error) setError(null);
              }}
              onBlur={() => setTouched(prev => ({ ...prev, username: true }))}
              placeholder={t.usernamePlaceholder}
              className={`glass-input auth-input py-2.5 ps-10 pe-3.5 text-start ${
                usernameError ? 'glass-input-error' : ''
              }`}
              required
            />
          </div>
          {usernameError && (
            <p id="admin-user-error" className="fluid-caption mt-1.5 text-red-400">
              {usernameError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="admin-pass"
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
              id="admin-pass"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? 'admin-pass-error' : undefined}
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
            <p id="admin-pass-error" className="fluid-caption mt-1.5 text-red-400">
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
          {submitting ? t.signingIn : t.continueToConsole}
        </button>
      </form>
    </AuthSplitLayout>
  );
}
