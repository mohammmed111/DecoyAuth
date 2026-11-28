import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { useLanguage } from '@/i18n';
import { ApiError, registerUser } from '@/lib/api';

export function RegisterPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [modelType, setModelType] = useState<'LSTM' | 'RNN'>('LSTM');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 4) {
      setError(t.passwordMinLength);
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerUser({
        username: username.trim(),
        email: email.trim(),
        password,
        model_type: modelType,
      });
      navigate('/login', {
        replace: true,
        state: { registeredUsername: res.user.username },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t.registrationFailed);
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
          <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.createAccountTitle}</h1>
          <p className="auth-body mt-1.5 text-[#94A3B8]">{t.createAccountSubtitle}</p>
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
              htmlFor="reg-username"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.username}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="reg-username"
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
              htmlFor="reg-email"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.email}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="reg-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder={t.emailPlaceholder}
                className="glass-input auth-input py-2.5 ps-10 pe-3.5 text-start"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {t.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={t.createPasswordPlaceholder}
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

          {/* Neutral Monochrome Segmented Control */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              {t.generationModel}
            </span>
            <div
              role="radiogroup"
              aria-label={t.generationModel}
              className="grid grid-cols-2 gap-1 rounded-[10px] border border-white/[0.08] bg-white/[0.03] p-1"
            >
              {(
                [
                  { id: 'LSTM', label: t.lstmRecommended },
                  { id: 'RNN', label: t.rnnBaseline },
                ] as const
              ).map(option => {
                const active = modelType === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setModelType(option.id)}
                    className={`cursor-pointer rounded-[8px] px-2.5 py-2 text-center text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'border border-white/[0.16] bg-white/[0.08] text-white'
                        : 'border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="auth-primary-btn mt-2 inline-flex w-full cursor-pointer items-center justify-center px-4"
          >
            {submitting ? t.creatingAccount : t.createAccountButton}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-5 text-xs">
          <span className="text-slate-400">
            {t.alreadyHaveAccount}{' '}
            <Link
              to="/login"
              className="font-medium text-slate-200 transition-colors hover:text-white"
            >
              {t.signInButton}
            </Link>
          </span>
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
