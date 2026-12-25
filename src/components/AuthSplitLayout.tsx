import type { ReactNode } from 'react';
import { DecoyAuthBrand, DecoyAuthMark } from '@/components/DecoyAuthLogo';
import { FluidItem, FluidPage } from '@/components/MotionPrimitives';
import { LanguageToggle, useLanguage } from '@/i18n';

interface AuthSplitLayoutProps {
  children: ReactNode;
  footer: ReactNode;
  shakeKey?: number;
}

export function AuthSplitLayout({ children, footer, shakeKey = 0 }: AuthSplitLayoutProps) {
  const { t } = useLanguage();

  const tiles = [
    { value: t.tileAdminLiveValue, label: t.tileAdminLiveLabel },
    { value: t.tileAdminOracleValue, label: t.tileAdminOracleLabel },
  ];

  return (
    <FluidPage className="auth-viewport-center">
      <div className="lang-toggle-pinned">
        <LanguageToggle />
      </div>

      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : 'steady'}
        className={`auth-split-shell auth-card overflow-hidden ${shakeKey > 0 ? 'is-shaking' : ''}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
          {/* Start Panel — Admin Security Console Context (compact on mobile, full split >= 768px) */}
          <aside className="auth-split-aurora auth-card-pad relative flex flex-col justify-between overflow-hidden border-b border-white/[0.11] md:min-h-[clamp(440px,54dvh,580px)] md:border-b-0 md:border-e">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden items-center justify-center md:flex"
            >
              <div className="radar-ring h-[150px] w-[150px]" />
              <div className="radar-ring h-[236px] w-[236px]" />
              <div className="radar-ring h-[326px] w-[326px]" />
            </div>

            <FluidItem
              delay={0.03}
              className="relative z-10 flex flex-wrap items-center justify-between gap-2.5"
            >
              <DecoyAuthBrand />
              <span className="pill-primary fluid-caption px-2.5 py-1">
                <span className="sonar-dot is-live">
                  <b />
                </span>
                <span>{t.honeycheckerActive}</span>
              </span>
            </FluidItem>

            <FluidItem
              delay={0.09}
              className="relative z-10 mt-5 hidden flex-col items-center text-center md:my-0 md:flex"
            >
              <DecoyAuthMark className="h-[clamp(56px,5vw,76px)]" />

              <h2 className="fluid-section-title mt-3.5 font-semibold text-white">
                {t.splitAdminTitle}
              </h2>
              <p className="fluid-body mt-2 max-w-[34ch] text-[#CBD5E1]">{t.splitAdminBody}</p>
            </FluidItem>

            <FluidItem delay={0.15} className="relative z-10 hidden grid-cols-2 gap-3 md:grid">
              {tiles.map(tile => (
                <div key={tile.label} className="bento-inner px-3.5 py-3">
                  <div className="fluid-body font-mono font-semibold text-white">{tile.value}</div>
                  <div className="fluid-caption mt-1 text-[#CBD5E1]">{tile.label}</div>
                </div>
              ))}
            </FluidItem>
          </aside>

          {/* End Panel — Admin Login Form */}
          <main className="auth-card-pad flex flex-col justify-between">
            <div>{children}</div>
            <FluidItem delay={0.26} className="mt-6 border-t border-white/[0.11] pt-4">
              {footer}
            </FluidItem>
          </main>
        </div>
      </div>
    </FluidPage>
  );
}
