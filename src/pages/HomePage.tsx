import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { useLanguage } from '@/i18n';
import { fetchCurrentUser, tokenStore, type AuthUser } from '@/lib/api';

interface LocationState {
  user?: AuthUser;
}

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
  const state = (location.state as LocationState | null) ?? null;

  const [user, setUser] = useState<AuthUser | null>(state?.user ?? null);
  const [loading, setLoading] = useState(!state?.user);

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
    <AuthBackdrop>
      <div className="auth-card auth-card-pad">
        <DecoyAuthBrand className="mb-7" />

        {loading || !user ? (
          <div className="auth-body py-10 text-center text-slate-400">{t.verifyingSession}</div>
        ) : (
          <>
            <h1 className="auth-heading font-semibold text-[#F8FAFC]">
              {t.welcomePrefix}{' '}
              <span dir="ltr" className="inline-block">
                {user.username}
              </span>
            </h1>
            <p className="auth-body mt-1.5 text-[#94A3B8]">{t.homeSubtitle}</p>

            <div className="bento-inner mt-6 space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t.email}</span>
                <span dir="ltr" className="truncate font-mono text-slate-200">
                  {user.email}
                </span>
              </div>
              <div className="h-px bg-white/[0.06]" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t.generationModel}</span>
                <span className="tabular text-slate-200">
                  <span dir="ltr" className="font-mono">
                    {user.model_type} · {user.sweetword_count ?? 20}
                  </span>{' '}
                  {t.sweetwordsUnit}
                </span>
              </div>
              <div className="h-px bg-white/[0.06]" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t.statusLabel}</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {t.activeStatus}
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleLogout}
                className="auth-primary-btn inline-flex flex-1 cursor-pointer items-center justify-center gap-2 px-4"
              >
                <LogOut className="h-4 w-4" />
                <span>{t.signOut}</span>
              </button>
              <Link
                to="/admin-login"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-white/[0.1] bg-white/[0.04] px-4 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08]"
              >
                {t.adminConsole}
              </Link>
            </div>
          </>
        )}
      </div>
    </AuthBackdrop>
  );
}
