import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { SiteLogoMark } from '@/components/DecoyAuthLogo';
import { useLanguage } from '@/i18n';
import { ApiError, registerUser } from '@/lib/api';

export function RegisterPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({ username: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = t.createAccountTitle;
  }, [t.createAccountTitle]);

  const trimmedUsername = username.trim();
  const usernameError = touched.username
    ? !trimmedUsername
      ? t.usernameRequired
      : trimmedUsername.length < 2
        ? t.usernameMinLength
        : null
    : null;
  const passwordError = touched.password && password.length < 4 ? t.passwordMinLength : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setTouched({ username: true, password: true });

    if (trimmedUsername.length < 2 || password.length < 4) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerUser({
        username: trimmedUsername,
        password,
      });
      navigate('/login', {
        replace: true,
        state: { registeredUsername: res.user.username },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(t.usernameTaken);
      } else if (err instanceof ApiError && err.status === 0) {
        setError(err.message);
      } else {
        setError(t.registrationFailed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackdrop variant="auth">
      <div className="auth-card auth-card-pad">
        <div className="mb-6">
          <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.12] bg-white/[0.04] p-1.5">
            <SiteLogoMark className="h-full w-full" />
          </div>
          <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.createAccountTitle}</h1>
          <p className="auth-body mt-1.5 text-[#94A3B8]">{t.createAccountSubtitle}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="fluid-caption mb-5 flex items-start gap-2.5 rounded-[10px] border border-red-400/25 bg-red-500/[0.07] px-3.5 py-2.5 text-slate-100"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="reg-username"
              className="fluid-caption mb-1.5 block font-medium text-[#94A3B8]"
            >
              {t.username}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="reg-username"
                type="text"
                autoComplete="username"
                aria-invalid={Boolean(usernameError)}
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
            {usernameError && <p className="fluid-caption mt-1.5 text-red-400">{usernameError}</p>}
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="fluid-caption mb-1.5 block font-medium text-[#94A3B8]"
            >
              {t.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                aria-invalid={Boolean(passwordError)}
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                onBlur={() => setTouched(prev => ({ ...prev, password: true }))}
                placeholder={t.createPasswordPlaceholder}
                className={`glass-input auth-input py-2.5 ps-10 pe-10 ${
                  passwordError ? 'glass-input-error' : ''
                }`}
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
            {passwordError && <p className="fluid-caption mt-1.5 text-red-400">{passwordError}</p>}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="auth-primary-btn mt-2 inline-flex w-full cursor-pointer items-center justify-center px-4"
          >
            {submitting ? t.creatingAccount : t.createAccountButton}
          </button>
        </form>

        <div className="fluid-caption mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
          <span className="text-[#94A3B8]">
            {t.alreadyHaveAccount}{' '}
            <Link
              to="/login"
              className="font-medium text-[#F8FAFC] transition-colors hover:text-slate-200"
            >
              {t.signInButton}
            </Link>
          </span>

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
