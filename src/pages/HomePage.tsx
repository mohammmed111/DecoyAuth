import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { AuthSplitLayout } from '@/components/AuthSplitLayout';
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
    <AuthSplitLayout
      variant="login"
      footer={
        <div className="flex items-center justify-between gap-3 text-[12.5px]">
          <Link
            to="/admin-login"
            className="font-medium text-[#F8FAFC] transition-colors hover:text-slate-200"
          >
            {t.adminConsole}
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>{t.activeStatus}</span>
          </span>
        </div>
      }
    >
      {loading || !user ? (
        <div className="auth-body py-16 text-center text-slate-400">{t.verifyingSession}</div>
      ) : (
        <>
          <div className="mb-6">
            <h1 className="auth-heading font-semibold text-[#F8FAFC]">
              {t.welcomePrefix}{' '}
              <span dir="ltr" className="inline-block">
                {user.username}
              </span>
            </h1>
            <p className="auth-body mt-1.5 text-[#94A3B8]">{t.homeSubtitle}</p>
          </div>

          <div className="bento-inner space-y-3 p-4 text-xs">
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

          <button
            type="button"
            onClick={handleLogout}
            className="auth-primary-btn mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 px-4"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.signOut}</span>
          </button>
        </>
      )}
    </AuthSplitLayout>
  );
}
