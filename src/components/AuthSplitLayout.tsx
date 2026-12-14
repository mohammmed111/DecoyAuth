import type { ReactNode } from 'react';
import { DecoyAuthBrand, DecoyAuthMark } from '@/components/DecoyAuthLogo';
import { LanguageToggle, useLanguage } from '@/i18n';

interface AuthSplitLayoutProps {
  children: ReactNode;
  footer: ReactNode;
}

export function AuthSplitLayout({ children, footer }: AuthSplitLayoutProps) {
  const { t } = useLanguage();

  const tiles = [
    { value: t.tileAdminLiveValue, label: t.tileAdminLiveLabel },
    { value: t.tileAdminOracleValue, label: t.tileAdminOracleLabel },
  ];

  return (
    <div className="auth-viewport-center">
      <div className="lang-toggle-pinned">
        <LanguageToggle />
      </div>

      <div className="auth-split-shell auth-card overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,44fr)_minmax(0,56fr)]">
          {/* Start Panel — Admin Security Console Context (compact on mobile, full split >= 768px) */}
          <aside className="auth-split-aurora auth-card-pad relative flex flex-col justify-between overflow-hidden border-b border-white/[0.075] md:min-h-[clamp(440px,54dvh,600px)] md:border-b-0 md:border-e">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden items-center justify-center md:flex"
            >
              <div className="radar-ring h-[150px] w-[150px]" />
              <div className="radar-ring h-[236px] w-[236px]" />
              <div className="radar-ring h-[326px] w-[326px]" />
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
              <DecoyAuthBrand />
              <span className="glass-pill fluid-caption inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-medium text-slate-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>{t.honeycheckerActive}</span>
              </span>
            </div>

            <div className="relative z-10 mt-5 hidden flex-col items-center text-center md:my-0 md:flex">
              <div className="relative flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-9 rounded-full"
                  style={{
                    background:
                      'radial-gradient(circle at center, rgba(124, 58, 237, 0.42) 0%, rgba(147, 51, 234, 0.18) 46%, transparent 74%)',
                  }}
                />
                <DecoyAuthMark className="relative z-10 h-[clamp(56px,5vw,76px)]" />
              </div>

              <h2 className="fluid-section-title mt-3.5 font-semibold text-[#F8FAFC]">
                {t.splitAdminTitle}
              </h2>
              <p className="fluid-body mt-2 max-w-[34ch] text-[#94A3B8]">{t.splitAdminBody}</p>
            </div>

            <div className="relative z-10 hidden grid-cols-2 gap-3 md:grid">
              {tiles.map(tile => (
                <div
                  key={tile.label}
                  className="glass-nested-tile rounded-[12px] border border-white/[0.085] bg-[rgba(18,21,32,0.95)] px-3.5 py-3"
                >
                  <div className="fluid-body font-mono font-semibold text-[#F8FAFC]">
                    {tile.value}
                  </div>
                  <div className="fluid-caption mt-1 text-[#94A3B8]">{tile.label}</div>
                </div>
              ))}
            </div>
          </aside>

          {/* End Panel — Admin Login Form (deeper neutral charcoal smoked glass) */}
          <main className="auth-split-form auth-card-pad flex flex-col justify-between">
            <div>{children}</div>
            <div className="mt-6 border-t border-white/[0.07] pt-4">{footer}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
