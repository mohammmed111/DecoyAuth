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

  const breachCount = kpis?.detected_breaches ?? 0;
  const bannedCount = kpis?.banned_accounts ?? 0;

  const topKpis = [
    {
      label: t.kpiTotalUsers,
      value: kpis?.total_users ?? 0,
      icon: Users,
      cardClass: 'kpi-violet-bright',
      iconClass: 'kpi-icon-violet-bright text-purple-400',
      valueClass: '',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiRegistrations,
      value: kpis?.total_registrations ?? 0,
      icon: UserPlus,
      cardClass: 'kpi-violet-royal',
      iconClass: 'kpi-icon-violet-royal text-violet-400',
      valueClass: '',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiSuccessfulLogins,
      value: kpis?.successful_logins ?? 0,
      icon: LogIn,
      cardClass: 'kpi-emerald',
      iconClass: 'kpi-icon-emerald text-emerald-400',
      valueClass: '',
      spanClass: 'col-span-1 md:col-span-2 lg:col-span-1',
    },
    {
      label: t.kpiDetectedBreaches,
      value: breachCount,
      icon: ShieldAlert,
      cardClass: breachCount > 0 ? 'kpi-rose kpi-rose-active' : 'kpi-rose',
      iconClass: 'kpi-icon-rose text-rose-400',
      valueClass: breachCount > 0 ? 'kpi-value-rose' : '',
      spanClass: 'col-span-1 md:col-span-3 lg:col-span-1',
    },
    {
      label: t.kpiBannedAccounts,
      value: bannedCount,
      icon: Ban,
      cardClass: bannedCount > 0 ? 'kpi-amber kpi-amber-active' : 'kpi-amber',
      iconClass: 'kpi-icon-amber text-amber-400',
      valueClass: bannedCount > 0 ? 'kpi-value-amber' : '',
      spanClass: 'col-span-2 md:col-span-3 lg:col-span-1',
    },
  ];

  return (
    <div className="dashboard-viewport text-[#F8FAFC]">
      <div className="dashboard-shell">
        {/* 1. Top Adaptive Navbar (~7% viewport height on desktop) */}
        <header className="dashboard-navbar flex w-full shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/[0.09] border-t-white/[0.14] bg-[rgba(12,14,22,0.92)] shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-[20px]">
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
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.085] bg-white/[0.03] text-slate-300 transition-colors hover:border-white/18 hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <Link
              to="/login"
              className="fluid-caption hidden shrink-0 rounded-lg border border-white/[0.085] bg-white/[0.03] px-2.5 py-1.5 font-medium whitespace-nowrap text-slate-300 transition-colors hover:border-white/18 hover:text-white sm:inline-flex"
            >
              {t.userLogin}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.logout}
              title={t.logout}
              className="fluid-caption inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1.5 font-medium whitespace-nowrap text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.1]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </header>

        {loadError && (
          <div className="fluid-caption flex shrink-0 items-center gap-2 rounded-xl border border-red-400/25 bg-red-500/[0.08] px-4 py-2 text-slate-100">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span className="truncate">{loadError}</span>
          </div>
        )}

        {/* 2. Top 5 KPI Cards Row (~14-15% height on desktop; 3+2 on tablet; 2+2+1 on mobile) */}
        <section aria-label="Key security metrics" className="dashboard-kpi-grid">
          {topKpis.map(item => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className={`bento-card dashboard-kpi-card flex items-center justify-between gap-2.5 ${item.cardClass} ${item.spanClass}`}
              >
                <div className="min-w-0">
                  <p className="fluid-caption truncate font-medium text-[#94A3B8]">{item.label}</p>
                  <p dir="ltr" className={`fluid-kpi mt-1 font-semibold text-white ${item.valueClass}`}>
                    {item.value.toLocaleString('en-US')}
                  </p>
                </div>
                <span className={`bento-icon-pill ${item.iconClass}`}>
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
                <span className="bento-icon-pill">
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
              <GlowLineChart data={overview?.analytics ?? []} />
            </div>
          </section>

          {/* Real-Time Breach Alerts Feed */}
          <section className="bento-card bento-card-pad-compact relative flex min-h-0 flex-col overflow-hidden">
            <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="bento-icon-pill">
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
                  breachAlerts.length > 0
                    ? 'glass-badge-red border-red-500/25 bg-red-500/12 text-red-300'
                    : 'glass-badge-green border-emerald-500/25 bg-emerald-500/12 text-emerald-300'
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

            <div className="dashboard-alerts-scroll dark-scroll space-y-2 pe-0.5">
              {breachAlerts.length === 0 ? (
                <div className="bento-inner flex h-full min-h-[120px] flex-col items-center justify-center px-4 py-6 text-center">
                  <ShieldCheck className="mb-2 h-6 w-6 text-emerald-400" />
                  <p className="fluid-body font-medium text-slate-200">{t.noBreachesTitle}</p>
                  <p className="fluid-caption mt-1 max-w-[34ch] text-slate-400">
                    {t.noBreachesFallback}
                  </p>
                </div>
              ) : (
                breachAlerts.map(alert => {
                  const msg =
                    lang === 'ar' ? t.breachAlertFormatted(alert.username) : alert.details;
                  return (
                    <div
                      key={alert.id}
                      className={`glass-alert-item rounded-xl border px-3 py-2 transition-colors ${
                        alert.account_is_banned
                          ? 'glass-alert-banned border-rose-500/20 bg-[rgba(18,21,32,0.95)] hover:border-rose-500/35'
                          : 'glass-alert-unbanned border-emerald-500/20 bg-[rgba(18,21,32,0.95)] hover:border-emerald-500/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              alert.account_is_banned ? 'bg-[#F43F5E]' : 'bg-[#10B981]'
                            }`}
                          />
                          <span dir="ltr" className="fluid-caption font-semibold text-white">
                            {alert.username}
                          </span>
                          <span
                            dir="ltr"
                            className="glass-ip-pill fluid-badge tabular rounded-md border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[#F1F5F9]"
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
                          dir="ltr"
                          className="fluid-badge tabular font-mono text-slate-400"
                          title={formatAlertTimestamp(alert.created_at)}
                        >
                          {formatAlertTimestamp(alert.created_at)} ·{' '}
                          {formatRelativeTime(alert.created_at, nowMs, t)}
                        </span>
                      </div>
                      <p className="fluid-caption mt-1 leading-snug text-slate-300">{msg}</p>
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
            <span className="bento-icon-pill">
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
