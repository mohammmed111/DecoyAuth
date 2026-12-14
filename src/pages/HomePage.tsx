import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { useLanguage } from '@/i18n';
import { fetchCurrentUser, tokenStore, type AuthUser } from '@/lib/api';

interface LocationState {
  user?: AuthUser;
}

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLanguage();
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
    <AuthBackdrop>
      <div className="auth-card auth-card-pad">
        {loading || !user ? (
          <div className="auth-body py-12 text-center text-slate-400">{t.verifyingSession}</div>
        ) : (
          <>
            <div className="mb-6">
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-[#F8FAFC]">
                <User className="h-[18px] w-[18px]" />
              </div>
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
                <span className="text-slate-400">{t.username}</span>
                <span dir="ltr" className="font-mono text-slate-200">
                  {user.username}
                </span>
              </div>
              <div className="h-px bg-white/[0.06]" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{t.memberSince}</span>
                <span dir="ltr" className="tabular font-mono text-slate-200">
                  {formatDate(user.created_at)}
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
      </div>
    </AuthBackdrop>
  );
}
