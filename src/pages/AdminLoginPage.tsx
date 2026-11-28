import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { useLanguage } from '@/i18n';
import { adminLogin, ApiError, tokenStore } from '@/lib/api';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { isRtl, t } = useLanguage();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (tokenStore.getAdminToken()) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await adminLogin({ username: username.trim(), password });
      tokenStore.setAdminToken(res.token);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError && err.message !== 'Invalid administrator credentials'
          ? err.message
          : t.invalidAdminCredentials
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="auth-card auth-card-pad">
        <DecoyAuthBrand className="mb-7" />

        <div className="mb-6">
          <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.consoleSignInTitle}</h1>
          <p className="auth-body mt-1.5 text-[#94A3B8]">{t.consoleSignInSubtitle}</p>
        </div>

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
              htmlFor="admin-user"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.username}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="admin-user"
                type="text"
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="glass-input auth-input py-2.5 ps-10 pe-3.5 text-start"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-pass"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="admin-pass"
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
            {submitting ? t.signingIn : t.continueToConsole}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-5 text-xs">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-slate-300 transition-colors hover:text-white"
          >
            {isRtl ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{t.userSignInLink}</span>
          </Link>
          <span dir="ltr" className="font-mono text-[11px] text-slate-400">
            admin / admin123
          </span>
        </div>
      </div>
    </AuthBackdrop>
  );
}
