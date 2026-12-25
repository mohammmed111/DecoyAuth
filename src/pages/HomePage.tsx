import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { AuthBackdrop } from '@/components/AuthBackdrop';
import { FluidItem, FluidPage } from '@/components/MotionPrimitives';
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
    <FluidPage>
      <AuthBackdrop variant="home">
        <div className="auth-card auth-card-pad">
          {loading || !user ? (
            <div className="auth-body py-12 text-center text-[#CBD5E1]">{t.verifyingSession}</div>
          ) : (
            <div className="space-y-6">
              <FluidItem delay={0.04} className="flex items-center gap-3.5">
                <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[#C084FC]/35 bg-[#A855F7]/[0.14] text-[#C084FC]">
                  <User aria-hidden="true" className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="auth-heading font-semibold text-white">
                    {t.welcomePrefix}{' '}
                    <span dir="ltr" className="inline-block">
                      {user.username}
                    </span>
                  </h1>
                  <p className="auth-body mt-0.5 text-[#CBD5E1]">{t.homeSubtitle}</p>
                </div>
              </FluidItem>

              <FluidItem
                delay={0.11}
                className="bento-inner grid grid-cols-1 gap-4 p-[clamp(1rem,2vw,1.4rem)] sm:grid-cols-3"
              >
                <div>
                  <span className="fluid-caption block text-[#94A3B8]">{t.username}</span>
                  <span
                    dir="ltr"
                    className="fluid-body mt-1 inline-block font-mono font-semibold text-white"
                  >
                    {user.username}
                  </span>
                </div>
                <div>
                  <span className="fluid-caption block text-[#94A3B8]">{t.memberSince}</span>
                  <span className="fluid-body tabular mt-1 inline-block font-mono text-[#E2E8F0]">
                    {formatDate(user.created_at, lang)}
                  </span>
                </div>
                <div>
                  <span className="fluid-caption block text-[#94A3B8]">{t.statusLabel}</span>
                  <span className="fluid-body mt-1 inline-flex items-center gap-2 font-medium text-white">
                    <span className="sonar-dot is-live">
                      <b />
                    </span>
                    <span>{t.activeStatus}</span>
                  </span>
                </div>
              </FluidItem>

              <FluidItem delay={0.18} className="flex justify-end">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="auth-primary-btn inline-flex w-full cursor-pointer items-center justify-center gap-2 px-6 sm:w-auto"
                >
                  <LogOut aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
                  <span>{t.signOut}</span>
                </button>
              </FluidItem>
            </div>
          )}
        </div>
      </AuthBackdrop>
    </FluidPage>
  );
}
