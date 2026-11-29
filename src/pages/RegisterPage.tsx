import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
import { useLanguage } from '@/i18n';
import { ApiError, registerUser } from '@/lib/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [modelType, setModelType] = useState<'LSTM' | 'RNN'>('LSTM');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({ username: false, email: false, password: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const usernameError = touched.username && !username.trim() ? t.usernameRequired : null;
  const emailError =
    touched.email && (!email.trim() || !EMAIL_RE.test(email.trim())) ? t.emailInvalid : null;
  const passwordError =
    touched.password && password.length < 4 ? t.passwordMinLength : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setTouched({ username: true, email: true, password: true });

    if (!username.trim() || !EMAIL_RE.test(email.trim()) || password.length < 4) {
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
    <AuthSplitLayout
      variant="register"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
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
            {t.adminConsole}
          </Link>
        </div>
      }
    >
      <div className="mb-5">
        <h1 className="auth-heading font-semibold text-[#F8FAFC]">{t.createAccountTitle}</h1>
        <p className="auth-body mt-1.5 text-[#94A3B8]">{t.createAccountSubtitle}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-red-400/25 bg-red-500/[0.07] px-3.5 py-2.5 text-xs text-slate-100"
        >
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
        <div>
          <label
            htmlFor="reg-username"
            className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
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
          {usernameError && (
            <p className="mt-1 text-[11.5px] text-red-400">{usernameError}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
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
              aria-invalid={Boolean(emailError)}
              value={email}
              onChange={e => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              onBlur={() => setTouched(prev => ({ ...prev, email: true }))}
              placeholder={t.emailPlaceholder}
              className={`glass-input auth-input py-2.5 ps-10 pe-3.5 text-start ${
                emailError ? 'glass-input-error' : ''
              }`}
              required
            />
          </div>
          {emailError && <p className="mt-1 text-[11.5px] text-red-400">{emailError}</p>}
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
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
          {passwordError && (
            <p className="mt-1 text-[11.5px] text-red-400">{passwordError}</p>
          )}
        </div>

        {/* Monochrome Segmented Toggle matching Dashboard Operations Tabs */}
        <div>
          <span className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
            {t.generationModel}
          </span>
          <div
            role="radiogroup"
            aria-label={t.generationModel}
            className="grid grid-cols-2 gap-1 rounded-[10px] border border-white/[0.09] bg-[rgba(18,21,32,0.95)] p-1"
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
                      ? 'border border-white/[0.14] bg-white/[0.09] text-white'
                      : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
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
          className="auth-primary-btn mt-1.5 inline-flex w-full cursor-pointer items-center justify-center px-4"
        >
          {submitting ? t.creatingAccount : t.createAccountButton}
        </button>
      </form>
    </AuthSplitLayout>
  );
}
