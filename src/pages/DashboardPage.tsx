import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Ban,
  LogIn,
  LogOut,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
} from 'lucide-react';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { GlowLineChart } from '@/components/GlowLineChart';
import { SecurityOperationsPanel } from '@/components/SecurityOperationsPanel';
import { LanguageToggle, useLanguage, type Language, type TranslationDict } from '@/i18n';
import {
  ApiError,
  fetchAdminEvents,
  fetchAdminOverview,
  fetchAdminUsers,
  tokenStore,
  type AdminOverviewResponse,
  type ManagedUser,
  type SecurityEvent,
} from '@/lib/api';

function formatRelativeTime(iso: string, nowMs: number, t: TranslationDict) {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return t.justNow;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return t.minutesAgo(mins);
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t.hoursAgo(hrs);
  return t.daysAgo(Math.floor(hrs / 24));
}

function formatAlertTimestamp(iso: string, lang: Language) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const [isAdmin, setIsAdmin] = useState(() => Boolean(tokenStore.getAdminToken()));
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    document.title = `${t.brand} — ${t.securityConsole}`;
  }, [t.brand, t.securityConsole]);

  const fetchDashboardData = useCallback(async () => {
    const [ov, ev, us] = await Promise.all([
      fetchAdminOverview(),
      fetchAdminEvents({ limit: 300 }),
      fetchAdminUsers(),
    ]);
    return { ov, ev, us };
  }, []);

  const loadAll = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const { ov, ev, us } = await fetchDashboardData();
        setOverview(ov);
        setEvents(ev.events);
        setUsers(us.users);
        setNowMs(Date.now());
        setLoadError(null);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          tokenStore.clearAdminToken();
          setIsAdmin(false);
          navigate('/admin-login', { replace: true });
          return;
        }
        setLoadError(
          err instanceof ApiError
            ? err.status === 0
              ? t.serverUnreachable
              : err.message
            : t.failedToLoadTelemetry
        );
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [fetchDashboardData, navigate, t.failedToLoadTelemetry, t.serverUnreachable]
  );

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;

    const run = async () => {
      try {
        const { ov, ev, us } = await fetchDashboardData();
        if (cancelled) return;
        setOverview(ov);
        setEvents(ev.events);
        setUsers(us.users);
        setNowMs(Date.now());
        setLoadError(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          tokenStore.clearAdminToken();
          setIsAdmin(false);
          navigate('/admin-login', { replace: true });
          return;
        }
        setLoadError(
          err instanceof ApiError
            ? err.status === 0
              ? t.serverUnreachable
              : err.message
            : t.failedToLoadTelemetry
        );
      }
    };

    void run();
    const timer = window.setInterval(() => {
      void run();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isAdmin, fetchDashboardData, navigate, t.failedToLoadTelemetry, t.serverUnreachable]);

  const handleLogout = () => {
    tokenStore.clearAdminToken();
    setIsAdmin(false);
    setOverview(null);
    navigate('/admin-login', { replace: true });
  };

  if (!isAdmin) {
    return <Navigate to="/admin-login" replace />;
  }

  const isInitialLoading = overview === null && !loadError;
  const kpis = overview?.kpis;
  const breachAlerts = overview?.breach_alerts ?? [];

  const topKpis = [
    {
      label: t.kpiTotalUsers,
      value: kpis?.total_users ?? 0,
      icon: Users,
      accent: 'text-slate-200',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiRegistrations,
      value: kpis?.total_registrations ?? 0,
      icon: UserPlus,
      accent: 'text-violet-300',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiSuccessfulLogins,
      value: kpis?.successful_logins ?? 0,
      icon: LogIn,
      accent: 'text-emerald-300',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiDetectedBreaches,
      value: kpis?.detected_breaches ?? 0,
      icon: ShieldAlert,
      accent: (kpis?.detected_breaches ?? 0) > 0 ? 'text-red-400' : 'text-slate-200',
      spanClass: 'col-span-1 md:col-span-3 lg:col-span-1',
    },
    {
      label: t.kpiBannedAccounts,
      value: kpis?.banned_accounts ?? 0,
      icon: Ban,
      accent: (kpis?.banned_accounts ?? 0) > 0 ? 'text-red-400' : 'text-slate-200',
      spanClass: 'col-span-2 md:col-span-3 lg:col-span-1',
    },
  ];

  return (
    <div className="dashboard-viewport text-[#F8FAFC]">
      <div className="dashboard-shell">
        {/* 1. Top Adaptive Navbar */}
        <header className="bento-card dashboard-navbar flex w-full shrink-0 items-center justify-between gap-2">
          <DecoyAuthBrand className="shrink-0" />

          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span className="glass-pill fluid-caption hidden items-center gap-2 rounded-full border border-white/[0.085] bg-white/[0.035] px-3 py-1 font-medium whitespace-nowrap text-slate-300 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t.honeycheckerActive}
            </span>

            <LanguageToggle />

            <button
              type="button"
              onClick={() => void loadAll(true)}
              title={t.refreshTelemetry}
              aria-label={t.refreshTelemetry}
              aria-busy={refreshing}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.085] bg-white/[0.03] text-slate-300 transition-colors hover:border-white/18 hover:text-white sm:h-8 sm:w-8"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>

            <Link
              to="/login"
              className="fluid-caption hidden min-h-[32px] shrink-0 items-center rounded-lg border border-white/[0.085] bg-white/[0.03] px-2.5 py-1.5 font-medium whitespace-nowrap text-slate-300 transition-colors hover:border-white/18 hover:text-white sm:inline-flex"
            >
              {t.userLogin}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.logout}
              title={t.logout}
              className="fluid-caption inline-flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1.5 font-medium whitespace-nowrap text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.1] sm:min-h-[32px] sm:min-w-0"
            >
              <LogOut aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="fluid-caption flex shrink-0 items-center gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-2 text-slate-100"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-red-400" />
            <span className="truncate">{loadError}</span>
          </div>
        )}

        {/* 2. Top 5 KPI Cards Row */}
        <section aria-label="Key security metrics" className="dashboard-kpi-grid">
          {topKpis.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`bento-card dashboard-kpi-card flex items-center justify-between gap-2.5 ${item.spanClass}`}
              >
                <div className="min-w-0">
                  <p className="fluid-caption truncate font-medium text-[#94A3B8]">{item.label}</p>
                  {isInitialLoading ? (
                    <span
                      aria-label={t.loadingTelemetry}
                      className="mt-1.5 block h-7 w-12 animate-pulse rounded bg-white/[0.08] motion-reduce:animate-none"
                    />
                  ) : (
                    <p dir="ltr" className="fluid-kpi mt-1 font-semibold text-[#F8FAFC]">
                      {item.value.toLocaleString('en-US')}
                    </p>
                  )}
                </div>
                <span aria-hidden="true" className={`bento-icon-pill ${item.accent}`}>
                  <Icon className="h-[17px] w-[17px]" />
                </span>
              </div>
            );
          })}
        </section>

        {/* 3. Middle Section: Security Activity Chart (62%) + Real-Time Breach Alerts (38%) */}
        <div className="dashboard-middle-grid">
          {/* Security Activity Chart */}
          <section className="bento-card bento-card-aurora bento-card-pad-compact flex min-h-0 flex-col">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="bento-icon-pill">
                  <Activity className="h-4 w-4 text-white" />
                </span>
                <div className="min-w-0">
                  <p className="fluid-caption truncate font-medium text-[#94A3B8]">
                    {t.securityAnalyticsLabel}
                  </p>
                  <h2 className="fluid-section-title truncate font-semibold text-[#F8FAFC]">
                    {t.activityChartHeading}
                  </h2>
                </div>
              </div>
            </div>

            <div className="bento-inner mt-2.5 flex min-h-0 flex-1 flex-col p-[clamp(0.65rem,1vw,1rem)]">
              <GlowLineChart data={overview?.analytics ?? []} loading={isInitialLoading} />
            </div>
          </section>

          {/* Real-Time Breach Alerts Feed */}
          <section className="bento-card bento-card-pad-compact relative flex min-h-0 flex-col overflow-hidden">
            <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden="true" className="bento-icon-pill">
                  <Radar className="h-4 w-4 text-white" />
                </span>
                <div className="min-w-0">
                  <p className="fluid-caption truncate font-medium text-[#94A3B8]">
                    {t.breachAlertsLabel}
                  </p>
                  <h2 className="fluid-section-title truncate font-semibold text-[#F8FAFC]">
                    {t.breachAlertsHeading}
                  </h2>
                </div>
              </div>

              <span
                dir="ltr"
                className={`glass-pill fluid-badge tabular inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono font-medium ${
                  isInitialLoading
                    ? 'border-white/[0.12] bg-white/[0.04] text-slate-300'
                    : breachAlerts.length > 0
                      ? 'glass-badge-red border-red-500/25 bg-red-500/12 text-red-300'
                      : 'glass-badge-green border-emerald-500/25 bg-emerald-500/12 text-emerald-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isInitialLoading
                      ? 'bg-slate-400'
                      : breachAlerts.length > 0
                        ? 'bg-red-500'
                        : 'bg-emerald-400'
                  }`}
                />
                {isInitialLoading ? '—' : breachAlerts.length}
              </span>
            </div>

            <div
              className={`dashboard-alerts-scroll dark-scroll space-y-2 pe-0.5 ${
                breachAlerts.length > 2 ? 'scroll-fade-bottom pb-4' : ''
              }`}
            >
              {isInitialLoading ? (
                <div className="space-y-2" aria-busy="true" aria-label={t.loadingTelemetry}>
                  <div className="bento-inner h-[76px] animate-pulse motion-reduce:animate-none" />
                  <div className="bento-inner h-[76px] animate-pulse motion-reduce:animate-none" />
                </div>
              ) : breachAlerts.length === 0 ? (
                <div className="bento-inner flex h-full min-h-[120px] flex-col items-center justify-center px-4 py-6 text-center">
                  <ShieldCheck aria-hidden="true" className="mb-2 h-6 w-6 text-emerald-400" />
                  <p className="fluid-body font-medium text-slate-200">{t.noBreachesTitle}</p>
                  <p className="fluid-caption mt-1 max-w-[34ch] text-slate-400">
                    {t.noBreachesFallback}
                  </p>
                </div>
              ) : (
                breachAlerts.map(alert => {
                  const msg =
                    lang === 'ar' ? t.breachAlertFormatted(alert.username) : alert.details;
                  const formattedTs = formatAlertTimestamp(alert.created_at, lang);
                  return (
                    <div
                      key={alert.id}
                      className="glass-alert-item rounded-xl border border-red-500/20 bg-[rgba(18,21,32,0.95)] px-3 py-2 transition-colors hover:border-red-500/35"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                          <span dir="ltr" className="fluid-caption font-semibold text-white">
                            {alert.username}
                          </span>
                          <span
                            dir="ltr"
                            className="fluid-badge tabular rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-slate-300"
                          >
                            {alert.ip_address}
                          </span>
                          <span
                            className={`glass-pill fluid-badge inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
                              alert.account_is_banned
                                ? 'glass-badge-red border-red-500/25 bg-red-500/12 text-red-300'
                                : 'glass-badge-green border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            {alert.account_is_banned
                              ? t.autoBannedBadge
                              : t.accountRestoredBadge}
                          </span>
                        </div>

                        <span
                          className="fluid-badge tabular font-mono text-slate-400"
                          title={formattedTs}
                        >
                          {formattedTs} · {formatRelativeTime(alert.created_at, nowMs, t)}
                        </span>
                      </div>
                      <p dir="auto" className="fluid-caption mt-1 leading-snug text-slate-300">
                        {msg}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* 4. Bottom Section: Full-Width Tabbed Administrative Tables */}
        <section className="dashboard-bottom-section bento-card bento-card-pad-compact flex min-h-0 flex-col">
          <div className="mb-2.5 flex shrink-0 items-center gap-2.5">
            <span aria-hidden="true" className="bento-icon-pill">
              <SlidersHorizontal className="h-4 w-4 text-white" />
            </span>
            <div className="min-w-0">
              <p className="fluid-caption truncate font-medium text-[#94A3B8]">
                {t.operationsLabel}
              </p>
              <h2 className="fluid-section-title truncate font-semibold text-[#F8FAFC]">
                {t.operationsHeading}
              </h2>
            </div>
          </div>

          <SecurityOperationsPanel
            events={events}
            users={users}
            onDataMutated={() => loadAll(false)}
          />
        </section>
      </div>
    </div>
  );
}
