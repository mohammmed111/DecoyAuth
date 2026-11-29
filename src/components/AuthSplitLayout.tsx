import type { ReactNode } from 'react';
import { Radar, ShieldCheck } from 'lucide-react';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { LanguageToggle, useLanguage } from '@/i18n';

export type AuthSplitVariant = 'login' | 'register' | 'admin';

interface AuthSplitLayoutProps {
  variant: AuthSplitVariant;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthSplitLayout({ variant, children, footer }: AuthSplitLayoutProps) {
  const { t } = useLanguage();

  const showcase =
    variant === 'register'
      ? {
          icon: ShieldCheck,
          title: t.splitRegisterTitle,
          body: t.splitRegisterBody,
          tiles: [
            { value: t.tileEngineValue, label: t.tileEngineLabel, ltr: true },
            { value: t.tileSweetwordsValue, label: t.tileSweetwordsLabel, ltr: true },
          ],
        }
      : variant === 'admin'
        ? {
            icon: Radar,
            title: t.splitAdminTitle,
            body: t.splitAdminBody,
            tiles: [
              { value: t.tileAdminLiveValue, label: t.tileAdminLiveLabel, ltr: false },
              { value: t.tileAdminOracleValue, label: t.tileAdminOracleLabel, ltr: false },
            ],
          }
        : {
            icon: ShieldCheck,
            title: t.splitLoginTitle,
            body: t.splitLoginBody,
            tiles: [
              { value: t.tileEngineValue, label: t.tileEngineLabel, ltr: true },
              { value: t.tileSweetwordsValue, label: t.tileSweetwordsLabel, ltr: true },
            ],
          };

  const Icon = showcase.icon;

  return (
    <div className="relative flex min-h-svh w-full items-center justify-center px-4 py-12 sm:py-10">
      <div className="fixed top-5 end-5 z-20">
        <LanguageToggle />
      </div>

      <div className="auth-split-shell auth-card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,412fr)_minmax(0,468fr)]">
          {/* Start Panel — Bento Aurora Security Context */}
          <aside className="auth-split-aurora relative flex flex-col justify-between overflow-hidden border-b border-white/[0.075] p-6 sm:p-8 lg:min-h-[540px] lg:border-b-0 lg:border-e">
            {/* Concentric Radar Rings (echoing Dashboard Honeychecker Live card) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 hidden items-center justify-center sm:flex"
            >
              <div className="radar-ring h-[150px] w-[150px]" />
              <div className="radar-ring h-[236px] w-[236px]" />
              <div className="radar-ring h-[326px] w-[326px]" />
            </div>

            {/* Top Row: Minimalist Brand + Live Status Pill */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <DecoyAuthBrand />
              <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>{t.honeycheckerActive}</span>
              </span>
            </div>

            {/* Center Emblem + Concise Product Context */}
            <div className="relative z-10 my-7 flex flex-col items-center text-center lg:my-0">
              <div className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full border border-white/[0.14] bg-[#141724]/92 text-[#F8FAFC]">
                <Icon className="h-[22px] w-[22px]" />
              </div>

              <h2 className="auth-heading mt-3.5 text-[1.2rem] font-semibold text-[#F8FAFC] sm:text-[1.25rem]">
                {showcase.title}
              </h2>
              <p className="mt-2 max-w-[320px] text-[13.5px] leading-[1.55] text-[#94A3B8]">
                {showcase.body}
              </p>
            </div>

            {/* Bottom Monochrome Mini KPI Tiles */}
            <div className="relative z-10 hidden grid-cols-2 gap-3 sm:grid">
              {showcase.tiles.map(tile => (
                <div
                  key={tile.label}
                  className="rounded-[12px] border border-white/[0.085] bg-[rgba(18,21,32,0.95)] px-3.5 py-3.5"
                >
                  <div
                    dir={tile.ltr ? 'ltr' : undefined}
                    className={`font-mono text-[13.5px] font-semibold text-[#F8FAFC] ${
                      tile.ltr ? 'text-start' : ''
                    }`}
                  >
                    {tile.value}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#94A3B8]">{tile.label}</div>
                </div>
              ))}
            </div>
          </aside>

          {/* End Panel — Focused Auth Form */}
          <main className="flex flex-col justify-between p-6 sm:p-8 lg:px-10 lg:py-9">
            <div>{children}</div>
            <div className="mt-7 border-t border-white/[0.07] pt-4">{footer}</div>
          </main>
        </div>
      </div>
    </div>
  );
}
