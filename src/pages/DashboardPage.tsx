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
import { LanguageToggle, useLanguage, type TranslationDict } from '@/i18n';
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

function formatAlertTimestamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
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
        setLoadError(err instanceof ApiError ? err.message : t.failedToLoadTelemetry);
      } finally {
        if (showSpinner) setRefreshing(false);
      }
    },
    [fetchDashboardData, navigate, t.failedToLoadTelemetry]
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
        setLoadError(err instanceof ApiError ? err.message : t.failedToLoadTelemetry);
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
  }, [isAdmin, fetchDashboardData, navigate, t.failedToLoadTelemetry]);

  const handleLogout = () => {
    tokenStore.clearAdminToken();
    setIsAdmin(false);
    setOverview(null);
    navigate('/admin-login', { replace: true });
  };

  if (!isAdmin) {
    return <Navigate to="/admin-login" replace />;
  }

  const kpis = overview?.kpis;
  const breachAlerts = overview?.breach_alerts ?? [];

  const topKpis = [
    {
      label: t.kpiTotalUsers,
      value: kpis?.total_users ?? 0,
      icon: Users,
      accent: 'text-slate-200',
    },
    {
      label: t.kpiRegistrations,
      value: kpis?.total_registrations ?? 0,
      icon: UserPlus,
      accent: 'text-violet-300',
    },
    {
      label: t.kpiSuccessfulLogins,
      value: kpis?.successful_logins ?? 0,
      icon: LogIn,
      accent: 'text-emerald-300',
    },
    {
      label: t.kpiDetectedBreaches,
      value: kpis?.detected_breaches ?? 0,
      icon: ShieldAlert,
      accent: (kpis?.detected_breaches ?? 0) > 0 ? 'text-red-400' : 'text-slate-200',
    },
    {
      label: t.kpiBannedAccounts,
      value: kpis?.banned_accounts ?? 0,
      icon: Ban,
      accent: (kpis?.banned_accounts ?? 0) > 0 ? 'text-red-400' : 'text-slate-200',
    },
  ];

  return (
    <div className="dashboard-viewport flex w-full flex-col items-center text-[#F8FAFC]">
      <div className="dashboard-shell mx-auto flex min-h-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="mb-3.5 flex w-full shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] border-t-white/[0.14] bg-[rgba(12,14,22,0.92)] px-4 py-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-[20px]">
          <DecoyAuthBrand />

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.085] bg-white/[0.035] px-3 py-1 text-xs font-medium text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {t.honeycheckerActive}
            </span>

            <LanguageToggle />

            <button
              type="button"
              onClick={() => void loadAll(true)}
              title={t.refreshTelemetry}
              aria-label={t.refreshTelemetry}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/[0.085] bg-white/[0.03] text-slate-300 transition-colors hover:border-white/18 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <Link
              to="/login"
              className="hidden rounded-lg border border-white/[0.085] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/18 hover:text-white sm:inline-flex"
            >
              {t.userLogin}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.1]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t.logout}</span>
            </button>
          </div>
        </header>

        {loadError && (
          <div className="mb-3 flex shrink-0 items-center gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-2 text-xs text-slate-100">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{loadError}</span>
          </div>
        )}

        {/* 1. Top 5 KPI Cards */}
        <section
          aria-label="Key security metrics"
          className="mb-3.5 grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {topKpis.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="bento-card flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-medium text-[#94A3B8]">{item.label}</p>
                  <p
                    dir="ltr"
                    className="bento-kpi-compact mt-1 font-semibold text-[#F8FAFC]"
                  >
                    {item.value.toLocaleString('en-US')}
                  </p>
                </div>
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] ${item.accent}`}
                >
                  <Icon className="h-[17px] w-[17px]" />
                </span>
              </div>
            );
          })}
        </section>

        {/* Main 2-Column Bento Grid filling remaining 100vh viewport cleanly */}
        <div className="bento-grid min-h-0 flex-1">
          {/* LEFT COLUMN: Security Activity Chart + Real-Time Breach Alerts */}
          <div className="bento-col">
            {/* Security Activity Chart */}
            <section className="bento-card bento-card-aurora bento-card-pad-compact flex shrink-0 flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="bento-icon-pill">
                    <Activity className="h-4 w-4 text-white" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-medium text-[#94A3B8]">
                      {t.securityAnalyticsLabel}
                    </p>
                    <h2 className="bento-headline-compact font-semibold text-[#F8FAFC]">
                      {t.activityChartHeading}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="bento-inner mt-3.5 p-3.5">
                <GlowLineChart data={overview?.analytics ?? []} />
              </div>
            </section>

            {/* Real-Time Breach Alerts Section */}
            <section className="bento-card bento-card-pad-compact relative flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="bento-icon-pill">
                    <Radar className="h-4 w-4 text-white" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-medium text-[#94A3B8]">
                      {t.breachAlertsLabel}
                    </p>
                    <h2 className="bento-headline-compact font-semibold text-[#F8FAFC]">
                      {t.breachAlertsHeading}
                    </h2>
                  </div>
                </div>

                <span
                  dir="ltr"
                  className={`tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                    breachAlerts.length > 0
                      ? 'border-red-500/25 bg-red-500/12 text-red-300'
                      : 'border-emerald-500/25 bg-emerald-500/12 text-emerald-300'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      breachAlerts.length > 0 ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                  />
                  {breachAlerts.length}
                </span>
              </div>

              <div className="ops-scroll-host">
                <div className="ops-scroll-viewport dark-scroll space-y-2 pe-0.5">
                  {breachAlerts.length === 0 ? (
                    <div className="bento-inner flex h-full min-h-[120px] flex-col items-center justify-center px-4 py-6 text-center">
                      <ShieldCheck className="mb-2 h-6 w-6 text-emerald-400" />
                      <p className="text-xs font-medium text-slate-200">{t.noBreachesTitle}</p>
                      <p className="mt-1 max-w-[320px] text-[11.5px] text-slate-400">
                        {t.noBreachesFallback}
                      </p>
                    </div>
                  ) : (
                    breachAlerts.map(alert => {
                      const msg =
                        lang === 'ar'
                          ? t.breachAlertFormatted(alert.username)
                          : alert.details;
                      return (
                        <div
                          key={alert.id}
                          className="rounded-xl border border-red-500/20 bg-[rgba(18,21,32,0.95)] px-3.5 py-2.5 transition-colors hover:border-red-500/35"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                              <span dir="ltr" className="font-semibold text-white">
                                {alert.username}
                              </span>
                              <span
                                dir="ltr"
                                className="tabular rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-slate-300"
                              >
                                {alert.ip_address}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                  alert.account_is_banned
                                    ? 'border-red-500/25 bg-red-500/12 text-red-300'
                                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                                }`}
                              >
                                {alert.account_is_banned
                                  ? t.autoBannedBadge
                                  : t.accountRestoredBadge}
                              </span>
                            </div>

                            <span
                              dir="ltr"
                              className="tabular font-mono text-[10.5px] text-slate-400"
                              title={formatAlertTimestamp(alert.created_at)}
                            >
                              {formatAlertTimestamp(alert.created_at)} ·{' '}
                              {formatRelativeTime(alert.created_at, nowMs, t)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11.5px] leading-snug text-slate-300">{msg}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Organized Administrative Tables (4 Tabs) */}
          <div className="bento-col">
            <section className="bento-card bento-card-pad-compact flex min-h-0 flex-1 flex-col">
              <div className="mb-3 flex shrink-0 items-center gap-2.5">
                <span className="bento-icon-pill">
                  <SlidersHorizontal className="h-4 w-4 text-white" />
                </span>
                <div>
                  <p className="text-[11.5px] font-medium text-[#94A3B8]">{t.operationsLabel}</p>
                  <h2 className="bento-headline-compact font-semibold text-[#F8FAFC]">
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
      </div>
    </div>
  );
}
