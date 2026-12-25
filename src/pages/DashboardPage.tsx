import { useCallback, useEffect, useState, type CSSProperties } from 'react';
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
import { FluidItem, FluidPage, RollingNumber } from '@/components/MotionPrimitives';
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

  // Strict 3-color KPI hierarchy with quiet inline corner icons (zero repetitive icon boxes)
  const topKpis = [
    {
      label: t.kpiTotalUsers,
      value: kpis?.total_users ?? 0,
      icon: Users,
      iconColor: 'text-[#94A3B8]',
      isAlertVal: false,
      spanClass: 'col-span-1',
    },
    {
      label: t.kpiRegistrations,
      value: kpis?.total_registrations ?? 0,
      icon: UserPlus,
      iconColor: 'text-[#C084FC]',
      isAlertVal: false,
      spanClass: 'col-span-1',
    },
    {
      label: t.kpiSuccessfulLogins,
      value: kpis?.successful_logins ?? 0,
      icon: LogIn,
      iconColor: 'text-[#C084FC]',
      isAlertVal: false,
      spanClass: 'col-span-1',
    },
    {
      label: t.kpiDetectedBreaches,
      value: kpis?.detected_breaches ?? 0,
      icon: ShieldAlert,
      iconColor: (kpis?.detected_breaches ?? 0) > 0 ? 'text-[#F87171]' : 'text-[#94A3B8]',
      isAlertVal: (kpis?.detected_breaches ?? 0) > 0,
      spanClass: 'col-span-1',
    },
    {
      label: t.kpiBannedAccounts,
      value: kpis?.banned_accounts ?? 0,
      icon: Ban,
      iconColor: (kpis?.banned_accounts ?? 0) > 0 ? 'text-[#F87171]' : 'text-[#94A3B8]',
      isAlertVal: (kpis?.banned_accounts ?? 0) > 0,
      spanClass: 'col-span-2 sm:col-span-1',
    },
  ];

  return (
    <FluidPage className="dashboard-viewport flex w-full flex-col text-[#F8FAFC] lg:h-[100dvh] lg:overflow-hidden">
      <div className="dashboard-shell mx-auto flex min-h-0 w-full max-w-[min(1760px,92vw)] flex-1 flex-col gap-3 px-4 py-3 sm:px-6 lg:py-3.5">
        {/* 1. Top Adaptive SOC Navbar */}
        <FluidItem delay={0.015} className="shrink-0">
          <header className="bento-card dashboard-navbar flex w-full items-center justify-between gap-2">
            <DecoyAuthBrand className="shrink-0" />

            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span className="pill-primary fluid-caption hidden px-3 py-1 whitespace-nowrap md:inline-flex">
                <span className="sonar-dot is-live">
                  <b />
                </span>
                <span>{t.honeycheckerActive}</span>
              </span>

              <LanguageToggle />

              <button
                type="button"
                onClick={() => void loadAll(true)}
                title={t.refreshTelemetry}
                aria-label={t.refreshTelemetry}
                aria-busy={refreshing}
                className="ghost-metal-btn inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg sm:h-8 sm:w-8"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
              </button>

              <Link
                to="/login"
                className="ghost-metal-btn fluid-caption hidden min-h-[32px] shrink-0 items-center rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap sm:inline-flex"
              >
                {t.userLogin}
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                aria-label={t.logout}
                title={t.logout}
                className="ghost-metal-btn fluid-caption inline-flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium whitespace-nowrap sm:min-h-[32px] sm:min-w-0"
              >
                <LogOut aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" />
                <span className="hidden sm:inline">{t.logout}</span>
              </button>
            </div>
          </header>
        </FluidItem>

        {loadError && (
          <div
            role="alert"
            className="fluid-caption flex shrink-0 items-center gap-2 rounded-xl border border-[#F87171]/50 bg-[#26121A] px-4 py-2 text-white"
          >
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-[#F87171]" />
            <span className="truncate">{loadError}</span>
          </div>
        )}

        {/* 2. Top 5 KPI Cards Row — Tight Cockpit Proportions Below 1800px, Balanced 8.5% Above */}
        <section
          aria-label="Key security metrics"
          className="dashboard-kpi-grid grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {topKpis.map((item, idx) => {
            const Icon = item.icon;
            return (
              <FluidItem key={item.label} delay={0.035 + idx * 0.025} className={item.spanClass}>
                <div className="bento-card dashboard-kpi-card flex h-full min-w-0 flex-col justify-between gap-1.5 p-3 lg:p-3.5">
                  <div className="flex items-center gap-2">
                    <Icon aria-hidden="true" className={`h-[0.95rem] w-[0.95rem] shrink-0 ${item.iconColor}`} />
                    <p className="fluid-caption truncate font-medium text-[#CBD5E1]">{item.label}</p>
                  </div>
                  {isInitialLoading ? (
                    <span
                      aria-label={t.loadingTelemetry}
                      className="block h-7 w-12 animate-pulse rounded bg-[#1D2135] motion-reduce:animate-none"
                    />
                  ) : (
                    <p
                      className={`dashboard-kpi-num tabular text-xl leading-tight font-semibold tracking-[-0.025em] rtl:tracking-normal lg:text-2xl ${
                        item.isAlertVal ? 'text-[#F87171]' : 'text-white'
                      }`}
                    >
                      <RollingNumber value={item.value} />
                    </p>
                  )}
                </div>
              </FluidItem>
            );
          })}
        </section>

        {/* 3. Middle Section: Security Activity Chart + Real-Time Breach Alerts */}
        <div className="dashboard-middle-row grid shrink-0 grid-cols-1 items-stretch gap-3.5 lg:grid-cols-12">
          {/* Security Activity Chart */}
          <FluidItem delay={0.12} className="dashboard-middle-chart flex min-h-0 flex-col lg:col-span-7">
            <section className="bento-card bento-card-aurora flex h-full min-h-0 flex-col overflow-hidden">
              <div className="dashboard-panel-head">
                <div className="flex min-w-0 items-center gap-2">
                  <Activity aria-hidden="true" className="h-[0.95rem] w-[0.95rem] shrink-0 text-[#C084FC]" />
                  <h2 className="fluid-section-title truncate font-semibold text-white">
                    {t.securityAnalyticsLabel}
                  </h2>
                </div>
              </div>

              <div className="dashboard-chart-well h-[270px] sm:h-[300px] lg:h-auto lg:min-h-0 lg:flex-1">
                <GlowLineChart data={overview?.analytics ?? []} loading={isInitialLoading} />
              </div>
            </section>
          </FluidItem>

          {/* Real-Time Breach Alerts Feed — Tightly Proportioned Beside Chart */}
          <FluidItem delay={0.16} className="dashboard-middle-alerts flex min-h-0 flex-col lg:col-span-5">
            <section className="bento-card relative flex h-full min-h-0 flex-col overflow-hidden">
              <div className="dashboard-panel-head">
                <div className="flex min-w-0 items-center gap-2">
                  <Radar
                    aria-hidden="true"
                    className={`h-[0.95rem] w-[0.95rem] shrink-0 ${
                      breachAlerts.length > 0 ? 'text-[#F87171]' : 'text-[#C084FC]'
                    }`}
                  />
                  <h2 className="fluid-section-title truncate font-semibold text-white">
                    {t.breachAlertsLabel}
                  </h2>
                </div>

                <span
                  dir="ltr"
                  className={`fluid-badge tabular shrink-0 px-2.5 py-0.5 font-mono ${
                    isInitialLoading
                      ? 'pill-neutral'
                      : breachAlerts.length > 0
                        ? 'pill-alert'
                        : 'pill-primary'
                  }`}
                >
                  <span
                    className={`sonar-dot ${!isInitialLoading && breachAlerts.length > 0 ? 'is-live' : ''}`}
                    style={
                      {
                        '--dot-c': isInitialLoading
                          ? '#94A3B8'
                          : breachAlerts.length > 0
                            ? '#F87171'
                            : '#C084FC',
                      } as CSSProperties
                    }
                  >
                    <b />
                  </span>
                  <span>{isInitialLoading ? '—' : breachAlerts.length}</span>
                </span>
              </div>

              <div className="dashboard-alerts-scroll dark-scroll space-y-2 p-3">
                {isInitialLoading ? (
                  <div className="space-y-2" aria-busy="true" aria-label={t.loadingTelemetry}>
                    <div className="h-[74px] animate-pulse rounded-[9px] bg-[#16192A] motion-reduce:animate-none" />
                    <div className="h-[74px] animate-pulse rounded-[9px] bg-[#16192A] motion-reduce:animate-none" />
                  </div>
                ) : breachAlerts.length === 0 ? (
                  <div className="flex h-full min-h-[120px] flex-col items-center justify-center px-4 py-6 text-center">
                    <ShieldCheck aria-hidden="true" className="mb-2 h-6 w-6 text-[#C084FC]" />
                    <p className="fluid-body font-semibold text-white">{t.noBreachesTitle}</p>
                    <p className="fluid-caption mt-1 max-w-[34ch] text-[#CBD5E1]">
                      {t.noBreachesFallback}
                    </p>
                  </div>
                ) : (
                  breachAlerts.map(alert => {
                    const msg =
                      lang === 'ar' ? t.breachAlertFormatted(alert.username) : alert.details;
                    const formattedTs = formatAlertTimestamp(alert.created_at, lang);
                    return (
                      <div key={alert.id} className="breach-alert-row px-3 py-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`sonar-dot ${alert.account_is_banned ? 'is-live' : ''}`}
                              style={
                                {
                                  '--dot-c': alert.account_is_banned ? '#F87171' : '#C084FC',
                                } as CSSProperties
                              }
                            >
                              <b />
                            </span>
                            <span dir="ltr" className="fluid-caption font-semibold text-white">
                              {alert.username}
                            </span>
                            <span
                              dir="ltr"
                              className="fluid-badge tabular rounded-[5px] border border-white/[0.12] bg-[#1A1D2D] px-1.5 py-0.5 font-mono text-[#E2E8F0]"
                            >
                              {alert.ip_address}
                            </span>
                            <span
                              className={`fluid-badge px-2 py-0.5 ${
                                alert.account_is_banned ? 'pill-alert' : 'pill-primary'
                              }`}
                            >
                              {alert.account_is_banned
                                ? t.autoBannedBadge
                                : t.accountRestoredBadge}
                            </span>
                          </div>

                          <span
                            className="fluid-badge tabular font-mono text-[#94A3B8]"
                            title={formattedTs}
                          >
                            {formatRelativeTime(alert.created_at, nowMs, t)}
                          </span>
                        </div>
                        <p dir="auto" className="fluid-caption mt-1.5 leading-snug text-[#E2E8F0]">
                          {msg}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </FluidItem>
        </div>

        {/* 4. Bottom Section: Slot capped to remaining cockpit height; card shrinks < 1800px, anchors to bottom >= 1800px */}
        <FluidItem delay={0.2} className="dashboard-audit-slot flex flex-col lg:min-h-0 lg:flex-1">
          <section className="bento-card dashboard-audit-card flex flex-col overflow-hidden lg:max-h-full lg:min-h-0">
            <div className="dashboard-panel-head">
              <div className="flex min-w-0 items-center gap-2">
                <SlidersHorizontal
                  aria-hidden="true"
                  className="h-[0.95rem] w-[0.95rem] shrink-0 text-[#C084FC]"
                />
                <h2 className="fluid-section-title truncate font-semibold text-white">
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
        </FluidItem>
      </div>
    </FluidPage>
  );
}
