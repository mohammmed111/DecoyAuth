import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { useLanguage, type Language } from '@/i18n';
import { fetchCurrentUser, tokenStore, type AuthUser } from '@/lib/api';

interface LocationState {
  user?: AuthUser;
}

function formatDate(iso: string, lang: Language) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, t } = useLanguage();
  const state = (location.state as LocationState | null) ?? null;

  const [user, setUser] = useState<AuthUser | null>(state?.user ?? null);
  const [loading, setLoading] = useState(!state?.user);

  useEffect(() => {
    document.title = t.portalName;
  }, [t.portalName]);

  useEffect(() => {
    const token = tokenStore.getUserToken();
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    let cancelled = false;
    fetchCurrentUser()
      .then(res => {
        if (!cancelled) {
          setUser(res.user);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          tokenStore.clearUserToken();
          navigate('/login', { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const handleLogout = () => {
    tokenStore.clearUserToken();
    navigate('/login', { replace: true });
  };

  return (
    <AuthBackdrop variant="home">
      <div className="auth-card auth-card-pad">
        {loading || !user ? (
          <div className="auth-body py-12 text-center text-slate-400">{t.verifyingSession}</div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#F8FAFC]">
                <User aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="auth-heading font-semibold text-[#F8FAFC]">
                  {t.welcomePrefix}{' '}
                  <span dir="ltr" className="inline-block">
                    {user.username}
                  </span>
                </h1>
                <p className="auth-body mt-0.5 text-[#94A3B8]">{t.homeSubtitle}</p>
              </div>
            </div>

            <div className="bento-inner grid grid-cols-1 gap-4 p-[clamp(1rem,2vw,1.5rem)] sm:grid-cols-3">
              <div>
                <span className="fluid-caption block text-slate-400">{t.username}</span>
                <span dir="ltr" className="fluid-body mt-1 inline-block font-mono font-medium text-slate-100">
                  {user.username}
                </span>
              </div>
              <div>
                <span className="fluid-caption block text-slate-400">{t.memberSince}</span>
                <span className="fluid-body tabular mt-1 inline-block font-mono text-slate-100">
                  {formatDate(user.created_at, lang)}
                </span>
              </div>
              <div>
                <span className="fluid-caption block text-slate-400">{t.statusLabel}</span>
                <span className="fluid-body mt-1 inline-flex items-center gap-1.5 font-medium text-slate-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {t.activeStatus}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleLogout}
                className="auth-primary-btn inline-flex w-full cursor-pointer items-center justify-center gap-2 px-6 sm:w-auto"
              >
                <LogOut aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
                <span>{t.signOut}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </AuthBackdrop>
  );
}
