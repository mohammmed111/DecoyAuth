import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Ban,
  Cpu,
  Layers,
  LogOut,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { DecoyAuthBrand } from '@/components/DecoyAuthLogo';
import { GlowLineChart } from '@/components/GlowLineChart';
import { SecurityOperationsPanel } from '@/components/SecurityOperationsPanel';
import { LanguageToggle, useLanguage, type TranslationDict } from '@/i18n';
import {
  ApiError,
  fetchAdminBans,
  fetchAdminEvents,
  fetchAdminOverview,
  fetchAdminUsers,
  tokenStore,
  type AdminOverviewResponse,
  type BanRecord,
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

export function DashboardPage() {
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const [isAdmin, setIsAdmin] = useState(() => Boolean(tokenStore.getAdminToken()));
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [eventFilter, setEventFilter] = useState<string>('All');
  const [eventSearch, setEventSearch] = useState<string>('');
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const fetchDashboardData = useCallback(async () => {
    const [ov, ev, us, bn] = await Promise.all([
      fetchAdminOverview(),
      fetchAdminEvents({ event_type: eventFilter, search: eventSearch, limit: 120 }),
      fetchAdminUsers(),
      fetchAdminBans(),
    ]);
    return { ov, ev, us, bn };
  }, [eventFilter, eventSearch]);

  const loadAll = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const { ov, ev, us, bn } = await fetchDashboardData();
        setOverview(ov);
        setEvents(ev.events);
        setUsers(us.users);
        setBans(bn.bans);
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
        const { ov, ev, us, bn } = await fetchDashboardData();
        if (cancelled) return;
        setOverview(ov);
        setEvents(ev.events);
        setUsers(us.users);
        setBans(bn.bans);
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
  const modelMetrics = overview?.model_metrics;
  const latestAlert = overview?.latest_alert;
  const isCriticalAlert = latestAlert?.event_type === 'HONEYWORD_BREACH';
  const deltaPct = kpis?.attempts_change_pct ?? 0;

  const alertMessage = latestAlert
    ? lang === 'ar' && latestAlert.event_type === 'HONEYWORD_BREACH'
      ? t.breachAlertFormatted(latestAlert.username)
      : latestAlert.details
    : t.noBreachesFallback;

  return (
    <div className="flex min-h-svh w-full flex-col items-center text-[#F8FAFC]">
      <div className="dashboard-shell mx-auto">
        {/* Minimal Obsidian Top Navbar */}
        <header className="mb-6 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.09] border-t-white/[0.14] bg-[rgba(12,14,22,0.92)] px-5 py-3 shadow-[0_24px_60px_rgba(0,0,0,0.55)] backdrop-blur-[20px]">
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
          <div className="bento-table-text mb-5 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-4 py-3 text-slate-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Asymmetric 2-Column Bento Grid (equal bottom-aligned height) */}
        <div className="bento-grid">
          {/* FIRST COLUMN: Analytics (Large) + System Metrics (Compact) */}
          <div className="bento-col">
            {/* TOP-LEFT BENTO CARD (LARGE) */}
            <section className="bento-card bento-card-aurora bento-card-pad">
              <div className="flex items-center gap-3">
                <span className="bento-icon-pill">
                  <Activity className="h-4 w-4 text-white" />
                </span>
                <span className="text-[13.5px] font-medium text-[#94A3B8]">
                  {t.securityAnalyticsLabel}
                </span>
              </div>

              <h2 className="bento-headline mt-4 font-semibold text-[#F8FAFC]">
                {t.authBreachHeading}
              </h2>

              <div className="bento-inner mt-6 p-5 sm:p-6">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-400">{t.totalAttempts}</p>
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <span dir="ltr" className="bento-kpi-value font-semibold text-[#F8FAFC]">
                        {(kpis?.total_attempts ?? 0).toLocaleString('en-US')}
                      </span>
                      <span
                        dir="ltr"
                        className="tabular inline-flex items-center rounded-full border border-emerald-500/20 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-400"
                      >
                        {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                      </span>
                    </div>
                  </div>

                  <span className="tabular inline-flex items-center gap-1.5 text-xs text-slate-300">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        (kpis?.breach_attempts ?? 0) > 0 ? 'bg-red-500' : 'bg-emerald-400'
                      }`}
                    />
                    <span dir="ltr" className="font-mono font-medium text-slate-100">
                      {kpis?.breach_attempts ?? 0}
                    </span>
                    <span>{t.honeywordBreachesSuffix}</span>
                  </span>
                </div>

                <GlowLineChart data={overview?.analytics ?? []} />
              </div>
            </section>

            {/* BOTTOM-LEFT BENTO CARD (COMPACT) — Monochrome KPI Tiles */}
            <section className="bento-card bento-card-pad">
              <div className="flex items-center gap-3">
                <span className="bento-icon-pill">
                  <Layers className="h-4 w-4 text-white" />
                </span>
                <span className="text-[13.5px] font-medium text-[#94A3B8]">
                  {t.systemMetricsLabel}
                </span>
              </div>

              <h2 className="bento-headline mt-4 font-semibold text-[#F8FAFC]">
                {t.engineOverviewHeading}
              </h2>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    label: t.kpiRegisteredUsers,
                    value: String(kpis?.registered_users ?? 0),
                    icon: Users,
                  },
                  {
                    label: t.kpiBreachAttempts,
                    value: String(kpis?.breach_attempts ?? 0),
                    icon: ShieldAlert,
                  },
                  {
                    label: t.kpiBannedAccounts,
                    value: String(kpis?.banned_accounts ?? 0),
                    icon: Ban,
                  },
                  {
                    label: t.kpiLstmAccuracy,
                    value: `${(modelMetrics?.lstm.test_acc ?? kpis?.lstm_test_accuracy ?? 29.35).toFixed(2)}%`,
                    icon: Cpu,
                  },
                ].map(item => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="kpi-tile flex flex-col items-center justify-center px-3 py-5 text-center"
                    >
                      <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-200">
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span dir="ltr" className="bento-kpi-value font-semibold text-[#F8FAFC]">
                        {item.value}
                      </span>
                      <span className="mt-1.5 text-[12px] leading-tight text-[#94A3B8]">
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Real PyTorch Test Evaluation Comparison (ml/training_history.json) */}
              {modelMetrics && (
                <div className="mt-4 grid grid-cols-1 gap-2 border-t border-white/[0.06] pt-3.5 sm:grid-cols-2">
                  <div className="tabular flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs">
                    <span dir="ltr" className="font-mono font-semibold text-slate-100">
                      LSTM
                    </span>
                    <span dir="ltr" className="font-mono text-[11.5px] text-slate-400">
                      {t.metricAcc}{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.lstm.test_acc.toFixed(2)}%
                      </strong>{' '}
                      · {t.metricLoss}{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.lstm.test_loss.toFixed(4)}
                      </strong>{' '}
                      · PPL{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.lstm.perplexity.toFixed(2)}
                      </strong>
                    </span>
                  </div>

                  <div className="tabular flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-xs">
                    <span dir="ltr" className="font-mono font-semibold text-slate-300">
                      RNN
                    </span>
                    <span dir="ltr" className="font-mono text-[11.5px] text-slate-400">
                      {t.metricAcc}{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.rnn.test_acc.toFixed(2)}%
                      </strong>{' '}
                      · {t.metricLoss}{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.rnn.test_loss.toFixed(4)}
                      </strong>{' '}
                      · PPL{' '}
                      <strong className="font-medium text-slate-200">
                        {modelMetrics.rnn.perplexity.toFixed(2)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* SECOND COLUMN: Alerts (Compact) + Operations (Tall, stretches flush with Column 1) */}
          <div className="bento-col">
            {/* TOP-RIGHT BENTO CARD (COMPACT) */}
            <section className="bento-card bento-card-aurora bento-card-pad relative shrink-0 overflow-hidden">
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="bento-icon-pill">
                    <Radar className="h-4 w-4 text-white" />
                  </span>
                  <span className="text-[13.5px] font-medium text-[#94A3B8]">
                    {t.honeycheckerLiveLabel}
                  </span>
                </div>
                {latestAlert && (
                  <span className="tabular text-xs text-slate-400">
                    {formatRelativeTime(latestAlert.timestamp, nowMs, t)}
                  </span>
                )}
              </div>

              <h2 className="bento-headline relative z-10 mt-4 font-semibold text-[#F8FAFC]">
                {t.instantAlertsHeading}
              </h2>

              <div className="relative mt-7 flex min-h-[132px] items-center justify-center">
                <div className="radar-ring h-[165px] w-[165px]" />
                <div className="radar-ring h-[265px] w-[265px]" />
                <div className="radar-ring h-[365px] w-[365px]" />

                <div className="relative z-10 flex w-full max-w-[520px] items-center gap-3.5">
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/[0.12] bg-[#141724]/90 text-slate-100">
                    {isCriticalAlert ? (
                      <ShieldAlert className="h-[18px] w-[18px]" />
                    ) : (
                      <ShieldCheck className="h-[18px] w-[18px]" />
                    )}
                    <span
                      className={`absolute -end-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0D0F17] ${
                        isCriticalAlert ? 'bg-red-500' : 'bg-emerald-400'
                      }`}
                    />
                  </div>

                  <div className="flex-1 rounded-2xl border border-white/[0.09] border-t-white/[0.14] bg-[rgba(18,21,32,0.95)] px-4 py-3 backdrop-blur-xl">
                    <div className="tabular flex flex-wrap items-center gap-2 text-[11.5px] text-slate-400">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isCriticalAlert ? 'bg-red-500' : 'bg-emerald-400'
                          }`}
                        />
                        {isCriticalAlert ? t.honeywordBreachTitle : t.systemNominalTitle}
                      </span>
                      {latestAlert && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span dir="ltr" className="font-mono text-[11px] text-slate-400">
                            {latestAlert.ip_address}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="bento-table-text mt-1 leading-snug text-slate-200">
                      {alertMessage}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* BOTTOM-RIGHT BENTO CARD (TALL — fills remaining height flush with bottom-left) */}
            <section className="bento-card bento-card-pad flex min-h-0 flex-1 flex-col">
              <div className="flex items-center gap-3">
                <span className="bento-icon-pill">
                  <SlidersHorizontal className="h-4 w-4 text-white" />
                </span>
                <span className="text-[13.5px] font-medium text-[#94A3B8]">
                  {t.operationsLabel}
                </span>
              </div>

              <h2 className="bento-headline mt-4 mb-5 font-semibold text-[#F8FAFC]">
                {t.operationsHeading}
              </h2>

              <SecurityOperationsPanel
                events={events}
                users={users}
                bans={bans}
                eventFilter={eventFilter}
                eventSearch={eventSearch}
                onEventFilterChange={setEventFilter}
                onEventSearchChange={setEventSearch}
                onDataMutated={() => loadAll(false)}
              />
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
