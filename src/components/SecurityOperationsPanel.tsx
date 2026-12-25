import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  IconAlertCircle,
  IconCheck,
  IconCheckCircle,
  IconClose,
  IconLogIn,
  IconSearch,
  IconShieldCheck,
  IconUserPlus,
  IconUsers,
} from '@/components/Icons';
import { ELASTIC_SPRING, FLUID_EASE } from '@/components/MotionPrimitives';
import { useLanguage, type Language } from '@/i18n';
import {
  ApiError,
  banUser,
  unbanUser,
  type ManagedUser,
  type SecurityEvent,
} from '@/lib/api';

type AdminTab = 'breaches' | 'logins' | 'registrations' | 'users';
const TAB_ORDER: AdminTab[] = ['breaches', 'logins', 'registrations', 'users'];
const HEIGHT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SecurityOperationsPanelProps {
  events: SecurityEvent[];
  users: ManagedUser[];
  onDataMutated: () => Promise<void>;
}

function formatShortTime(iso: string, lang: Language) {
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

function matchesSearch(query: string, parts: Array<string | null | undefined>) {
  if (!query) return true;
  return parts.some(p => (p || '').toLowerCase().includes(query));
}

export function SecurityOperationsPanel({
  events,
  users,
  onDataMutated,
}: SecurityOperationsPanelProps) {
  const { lang, isRtl, t } = useLanguage();
  const reduced = useReducedMotion();
  const [activeTab, setActiveTab] = useState<AdminTab>('breaches');
  const [tabDir, setTabDir] = useState<1 | -1>(1);
  const [search, setSearch] = useState('');
  const [bannedOnly, setBannedOnly] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [recentDone, setRecentDone] = useState<{ id: string; label: string } | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const confirmTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const contentMeasureRef = useRef<HTMLDivElement | null>(null);
  const [tableViewportHeight, setTableViewportHeight] = useState<number | null>(null);

  const measureTableHeight = useCallback(() => {
    const scrollEl = scrollWrapRef.current;
    const contentEl = contentMeasureRef.current;
    if (!scrollEl || !contentEl) return;

    const rawContentH = Math.ceil(contentEl.offsetHeight);
    if (rawContentH <= 16) return;

    let maxAvailableH = 420;
    if (window.innerWidth >= 1024) {
      const slotEl = scrollEl.closest('.dashboard-audit-slot') as HTMLElement | null;
      const cardEl = scrollEl.closest('.dashboard-audit-card') as HTMLElement | null;
      if (slotEl) {
        const headEl = cardEl?.querySelector('.dashboard-panel-head') as HTMLElement | null;
        const toolbarEl = cardEl?.querySelector('.dashboard-ops-toolbar') as HTMLElement | null;
        maxAvailableH = Math.max(
          80,
          slotEl.clientHeight - (headEl?.offsetHeight ?? 0) - (toolbarEl?.offsetHeight ?? 0) - 2
        );
      } else {
        maxAvailableH = rawContentH;
      }
    }

    const nextH = Math.min(rawContentH, maxAvailableH);
    setTableViewportHeight(prev => (prev === nextH ? prev : nextH));
  }, []);

  useEffect(() => {
    const scrollEl = scrollWrapRef.current;
    const contentEl = contentMeasureRef.current;
    if (!scrollEl || !contentEl) return;

    const slotEl = scrollEl.closest('.dashboard-audit-slot') as HTMLElement | null;
    const cardEl = scrollEl.closest('.dashboard-audit-card') as HTMLElement | null;
    const toolbarEl = cardEl?.querySelector('.dashboard-ops-toolbar') as HTMLElement | null;

    const ro = new ResizeObserver(() => {
      measureTableHeight();
    });
    ro.observe(contentEl);
    if (slotEl) ro.observe(slotEl);
    if (toolbarEl) ro.observe(toolbarEl);

    const rafId = window.requestAnimationFrame(measureTableHeight);
    window.addEventListener('resize', measureTableHeight, { passive: true });
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureTableHeight);
      ro.disconnect();
    };
  }, [measureTableHeight]);

  useEffect(() => {
    if (scrollWrapRef.current) {
      scrollWrapRef.current.scrollTop = 0;
    }
    const rafId = window.requestAnimationFrame(measureTableHeight);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTab, search, bannedOnly, events.length, users.length, lang, measureTableHeight]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    };
  }, []);

  const selectTab = (nextTab: AdminTab) => {
    if (nextTab === activeTab) return;
    const prevIdx = TAB_ORDER.indexOf(activeTab);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    setTabDir(nextIdx >= prevIdx ? 1 : -1);
    setActiveTab(nextTab);
  };

  const normalizedQuery = search.trim().toLowerCase();

  const userById = useMemo(() => {
    const map = new Map<string, ManagedUser>();
    users.forEach(u => map.set(u.id, u));
    return map;
  }, [users]);

  const breachEvents = useMemo(
    () =>
      events.filter(
        ev =>
          ev.event_type === 'BREACH_DETECTED' &&
          matchesSearch(normalizedQuery, [ev.username, ev.ip_address, ev.details, ev.user_agent])
      ),
    [events, normalizedQuery]
  );

  const loginEvents = useMemo(
    () =>
      events.filter(
        ev =>
          (ev.event_type === 'LOGIN_SUCCESS' || ev.event_type === 'LOGIN_FAILED') &&
          matchesSearch(normalizedQuery, [ev.username, ev.ip_address, ev.details, ev.event_type])
      ),
    [events, normalizedQuery]
  );

  const registrationEvents = useMemo(
    () =>
      events.filter(
        ev =>
          ev.event_type === 'REGISTER' &&
          matchesSearch(normalizedQuery, [ev.username, ev.ip_address, ev.details])
      ),
    [events, normalizedQuery]
  );

  const filteredUsers = useMemo(
    () =>
      users.filter(u => {
        if (bannedOnly && !u.is_banned) return false;
        return matchesSearch(normalizedQuery, [u.username, u.id, u.is_banned ? 'banned' : 'active']);
      }),
    [users, bannedOnly, normalizedQuery]
  );

  const totalBreachCount = useMemo(
    () => events.filter(ev => ev.event_type === 'BREACH_DETECTED').length,
    [events]
  );
  const totalLoginCount = useMemo(
    () =>
      events.filter(ev => ev.event_type === 'LOGIN_SUCCESS' || ev.event_type === 'LOGIN_FAILED')
        .length,
    [events]
  );
  const totalRegCount = useMemo(
    () => events.filter(ev => ev.event_type === 'REGISTER').length,
    [events]
  );

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(prev => (prev?.text === text ? null : prev));
    }, 3600);
  };

  const handleToggleUserBan = async (user: ManagedUser) => {
    if (confirmingId !== user.id) {
      setConfirmingId(user.id);
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmingId(prev => (prev === user.id ? null : prev));
      }, 3500);
      return;
    }

    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    setConfirmingId(null);
    setBusyId(user.id);

    const wasBanned = user.is_banned;
    try {
      const res = wasBanned ? await unbanUser(user.id) : await banUser(user.id);
      const doneLabel = wasBanned ? t.actionUnbannedDone : t.actionBannedDone;
      setRecentDone({ id: user.id, label: doneLabel });
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = window.setTimeout(() => {
        setRecentDone(prev => (prev?.id === user.id ? null : prev));
      }, 1800);
      showNotice('ok', res.message);
      await onDataMutated();
    } catch (err) {
      showNotice(
        'err',
        err instanceof ApiError
          ? err.status === 0
            ? t.serverUnreachable
            : err.message
          : 'Action failed'
      );
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { id: AdminTab; label: string; count: number; alert?: boolean }[] = [
    { id: 'breaches', label: t.tabBreaches, count: totalBreachCount, alert: totalBreachCount > 0 },
    { id: 'logins', label: t.tabLogins, count: totalLoginCount },
    { id: 'registrations', label: t.tabRegistrations, count: totalRegCount },
    { id: 'users', label: t.tabUsersBanned, count: users.length },
  ];

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const last = tabs.length - 1;
    let nextIdx: number | null = null;
    const forwardKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const backwardKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    if (e.key === forwardKey) nextIdx = idx === last ? 0 : idx + 1;
    else if (e.key === backwardKey) nextIdx = idx === 0 ? last : idx - 1;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = last;

    if (nextIdx !== null) {
      e.preventDefault();
      selectTab(tabs[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const slideOffset = (isRtl ? -1 : 1) * tabDir * 14;

  return (
    <div className="dashboard-ops-shell relative flex min-h-0 flex-col">
      {/* Flattened Solid Toolbar Bar — 4 Tabs on Start Side, Search + Filter Grouped on End Side */}
      <div className="dashboard-ops-toolbar flex shrink-0 flex-col gap-2.5 border-b border-white/[0.085] bg-[#0E101B] px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div
          role="tablist"
          aria-label={t.tabsAriaLabel}
          className="grid shrink-0 grid-cols-2 gap-1 rounded-[9px] border border-white/[0.12] bg-[#0A0C14] p-0.5 sm:inline-flex sm:items-center sm:gap-1"
        >
          {tabs.map((tab, idx) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={el => {
                  tabRefs.current[idx] = el;
                }}
                id={`ops-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`ops-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                onKeyDown={e => handleTabKeyDown(e, idx)}
                className={`fluid-caption relative inline-flex min-h-[32px] min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-[7px] px-2 py-1 font-medium whitespace-nowrap transition-colors sm:shrink-0 sm:px-2.5 ${
                  active ? 'text-white' : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ops-tab-pill"
                    transition={ELASTIC_SPRING}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[7px] border border-[#C084FC]/50 bg-[#231838]"
                  />
                )}
                <span className="relative z-10 truncate">{tab.label}</span>
                <span
                  dir="ltr"
                  className={`tabular relative z-10 shrink-0 rounded-[5px] px-1.5 py-0.5 font-mono text-[10.5px] leading-none ${
                    tab.alert
                      ? 'bg-[#2D141C] text-[#FCA5A5]'
                      : 'bg-[#1A1D2E] text-[#E2E8F0]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* End-Grouped Search Input (w-full sm:w-72 lg:w-80) + Elastic All/Banned Toggle */}
        <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:w-auto lg:justify-end">
          <div className="relative w-full min-w-0 sm:w-72 lg:w-80">
            <IconSearch className="pointer-events-none absolute top-1/2 start-2.5 z-10 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              aria-label={t.searchPlaceholder}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className={`glass-input fluid-caption min-h-[34px] py-1.5 ps-8 ${
                search ? 'pe-8' : 'pe-3'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.clearSearch}
                className="absolute top-1/2 end-1.5 z-10 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <IconClose className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {activeTab === 'users' && (
            <div
              role="group"
              aria-label="Filter users"
              className="flex w-full shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.12] bg-[#0A0C14] p-0.5 sm:w-auto"
            >
              {[
                { key: 'all', active: !bannedOnly, label: t.filterAllUsers, onClick: () => setBannedOnly(false) },
                { key: 'banned', active: bannedOnly, label: t.filterBannedOnly, onClick: () => setBannedOnly(true) },
              ].map(opt => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={opt.active}
                  onClick={opt.onClick}
                  className={`fluid-caption relative flex-1 cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors sm:flex-none ${
                    opt.active ? 'text-white' : 'text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  {opt.active && (
                    <motion.span
                      layoutId="users-filter-pill"
                      transition={ELASTIC_SPRING}
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-md border ${
                        opt.key === 'banned'
                          ? 'border-[#F87171]/55 bg-[#30141C]'
                          : 'border-[#C084FC]/50 bg-[#231838]'
                      }`}
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Zero-CLS Live Action Feedback Toast Pill (100% Solid Opaque) */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            key={feedback.text}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: FLUID_EASE }}
            className="pointer-events-none absolute end-3 bottom-3 z-20 max-w-[calc(100%-1.5rem)]"
          >
            <div className="fluid-caption flex items-center gap-2 rounded-lg border border-[#C084FC]/45 bg-[#121523] px-3 py-1.5 text-white shadow-xl">
              {feedback.kind === 'ok' ? (
                <IconCheckCircle className="h-3.5 w-3.5 shrink-0 text-[#C084FC]" />
              ) : (
                <IconAlertCircle className="h-3.5 w-3.5 shrink-0 text-[#F87171]" />
              )}
              <span className="truncate">{feedback.text}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Flush Recessed Table Well — Smooth Fluid Morph Height Hugging Rows up to max-h-full */}
      <motion.div
        ref={scrollWrapRef}
        className="dashboard-table-scroll dark-scroll"
        initial={false}
        animate={
          reduced || tableViewportHeight === null ? undefined : { height: tableViewportHeight }
        }
        transition={{ duration: reduced ? 0 : 0.28, ease: HEIGHT_EASE }}
      >
        <div ref={contentMeasureRef} className="pb-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              role="tabpanel"
              id={`ops-panel-${activeTab}`}
              aria-labelledby={`ops-tab-${activeTab}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: slideOffset }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, x: 0 }}
              exit={
                reduced
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      x: -slideOffset * 0.5,
                      transition: { duration: 0.12, ease: FLUID_EASE },
                    }
              }
              transition={{ duration: reduced ? 0.1 : 0.2, ease: FLUID_EASE }}
            >
            {/* TAB 1: BREACHES — Tight Content-Fitted Side Columns + Flexible Wrapping Details */}
            {activeTab === 'breaches' && (
              <table className="dashboard-ops-table bento-table-text w-full min-w-[640px] table-auto border-collapse text-start">
                <thead className="glass-table-head fluid-caption sticky top-0 z-10 font-semibold">
                  <tr>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colTime}</th>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colUser}</th>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colIp}</th>
                    <th className="w-full min-w-[240px] px-4 py-2.5 text-start font-semibold">{t.colDetails}</th>
                    <th className="w-[1%] px-4 py-2.5 text-end font-semibold whitespace-nowrap">{t.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {breachEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#CBD5E1]">
                        <div className="flex flex-col items-center gap-1.5">
                          <IconShieldCheck className="h-5 w-5 text-[#C084FC]" />
                          <span>{t.noBreachLogs}</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    breachEvents.map(ev => {
                      const acct = ev.user_id ? userById.get(ev.user_id) : undefined;
                      const stillBanned = acct ? acct.is_banned : true;
                      const displayDetails =
                        lang === 'ar' ? t.breachAlertFormatted(ev.username) : ev.details;
                      return (
                        <tr
                          key={ev.id}
                          className="transition-colors hover:bg-[#131624]"
                        >
                          <td className="w-[1%] px-4 py-2.5 align-middle whitespace-nowrap text-[#94A3B8]">
                            <span className="fluid-caption tabular inline-block font-mono">
                              {formatShortTime(ev.created_at, lang)}
                            </span>
                          </td>
                          <td className="w-[1%] px-4 py-2.5 align-middle font-semibold whitespace-nowrap text-white">
                            <span dir="ltr" className="inline-block">
                              {ev.username}
                            </span>
                          </td>
                          <td className="w-[1%] px-4 py-2.5 align-middle whitespace-nowrap text-[#E2E8F0]">
                            <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                              {ev.ip_address}
                            </span>
                          </td>
                          <td
                            dir="auto"
                            className="w-full min-w-[240px] px-4 py-2.5 text-start align-middle leading-snug whitespace-normal text-[#CBD5E1]"
                          >
                            {displayDetails}
                          </td>
                          <td className="w-[1%] px-4 py-2.5 text-end align-middle whitespace-nowrap">
                            <span
                              className={`fluid-badge px-2.5 py-0.5 ${
                                stillBanned ? 'pill-alert' : 'pill-primary'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  stillBanned ? 'bg-[#F87171]' : 'bg-[#C084FC]'
                                }`}
                              />
                              {stillBanned ? t.autoBannedBadge : t.accountRestoredBadge}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB 2: LOGINS — Tight Content-Fitted Side Columns + Flexible Wrapping Details */}
            {activeTab === 'logins' && (
              <table className="dashboard-ops-table bento-table-text w-full min-w-[640px] table-auto border-collapse text-start">
                <thead className="glass-table-head fluid-caption sticky top-0 z-10 font-semibold">
                  <tr>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colTime}</th>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colUser}</th>
                    <th className="w-[1%] px-4 py-2.5 text-start font-semibold whitespace-nowrap">{t.colIp}</th>
                    <th className="w-full min-w-[240px] px-4 py-2.5 text-start font-semibold">{t.colDetails}</th>
                    <th className="w-[1%] px-4 py-2.5 text-end font-semibold whitespace-nowrap">{t.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {loginEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#CBD5E1]">
                        <div className="flex flex-col items-center gap-1.5">
                          <IconLogIn className="h-5 w-5 text-[#94A3B8]" />
                          <span>{t.noLoginLogs}</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    loginEvents.map(ev => {
                      const isSuccess = ev.event_type === 'LOGIN_SUCCESS';
                      return (
                        <tr
                          key={ev.id}
                          className="transition-colors hover:bg-[#131624]"
                        >
                          <td className="w-[1%] px-4 py-2.5 align-middle whitespace-nowrap text-[#94A3B8]">
                            <span className="fluid-caption tabular inline-block font-mono">
                              {formatShortTime(ev.created_at, lang)}
                            </span>
                          </td>
                          <td className="w-[1%] px-4 py-2.5 align-middle font-semibold whitespace-nowrap text-white">
                            <span dir="ltr" className="inline-block">
                              {ev.username}
                            </span>
                          </td>
                          <td className="w-[1%] px-4 py-2.5 align-middle whitespace-nowrap text-[#E2E8F0]">
                            <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                              {ev.ip_address}
                            </span>
                          </td>
                          <td
                            dir="auto"
                            className="w-full min-w-[240px] px-4 py-2.5 text-start align-middle leading-snug whitespace-normal text-[#CBD5E1]"
                          >
                            {ev.details}
                          </td>
                          <td className="w-[1%] px-4 py-2.5 text-end align-middle whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                isSuccess ? 'text-white' : 'text-[#94A3B8]'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  isSuccess ? 'bg-[#C084FC]' : 'bg-[#94A3B8]'
                                }`}
                              />
                              <span>{isSuccess ? t.statusLoginSuccess : t.statusLoginFailed}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB 3: REGISTRATIONS — Proportional 24% / 28% / 24% / 24% Desktop Columns */}
            {activeTab === 'registrations' && (
              <table className="dashboard-ops-table bento-table-text w-full table-fixed border-collapse text-start sm:min-w-[560px]">
                <thead className="glass-table-head fluid-caption sticky top-0 z-10 font-semibold">
                  <tr>
                    <th className="hidden px-4 py-2.5 text-start font-semibold whitespace-nowrap sm:table-cell sm:w-[24%]">
                      {t.colTime}
                    </th>
                    <th className="w-[42%] px-3 py-2.5 text-start font-semibold whitespace-nowrap sm:w-[28%] sm:px-4">
                      {t.colUser}
                    </th>
                    <th className="hidden px-4 py-2.5 text-start font-semibold whitespace-nowrap sm:table-cell sm:w-[24%]">
                      {t.colIp}
                    </th>
                    <th className="w-[58%] px-3 py-2.5 text-end font-semibold whitespace-nowrap sm:w-[24%] sm:px-4">
                      {t.colProtection}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {registrationEvents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center text-[#CBD5E1]">
                        <div className="flex flex-col items-center gap-1.5">
                          <IconUserPlus className="h-5 w-5 text-[#94A3B8]" />
                          <span>{t.noRegistrationLogs}</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    registrationEvents.map(ev => {
                      const user = ev.user_id ? userById.get(ev.user_id) : undefined;
                      const initialized = user ? user.protection_initialized : true;
                      return (
                        <tr
                          key={ev.id}
                          className="transition-colors hover:bg-[#131624]"
                        >
                          <td className="hidden truncate px-4 py-2.5 whitespace-nowrap text-[#94A3B8] sm:table-cell">
                            <span className="fluid-caption tabular inline-block font-mono">
                              {formatShortTime(ev.created_at, lang)}
                            </span>
                          </td>
                          <td className="truncate px-3 py-2.5 font-semibold whitespace-nowrap text-white sm:px-4">
                            <span dir="ltr" className="inline-block">
                              {ev.username}
                            </span>
                          </td>
                          <td className="hidden truncate px-4 py-2.5 whitespace-nowrap text-[#E2E8F0] sm:table-cell">
                            <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                              {ev.ip_address}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-end whitespace-nowrap sm:px-4">
                            <span
                              className={`fluid-badge px-2.5 py-0.5 ${
                                initialized ? 'pill-primary' : 'pill-neutral'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  initialized ? 'bg-[#C084FC]' : 'bg-[#94A3B8]'
                                }`}
                              />
                              {initialized ? t.protectionInitialized : t.protectionPending}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {/* TAB 4: USERS & BANNED — Balanced 32% / 28% / 22% / 18% Columns + Guaranteed 0px CLS */}
            {activeTab === 'users' && (
              <table className="dashboard-ops-table bento-table-text w-full table-auto border-collapse text-start sm:min-w-[820px] sm:table-fixed lg:min-w-0">
                <thead className="glass-table-head fluid-caption sticky top-0 z-10 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5 text-start font-semibold whitespace-nowrap sm:w-[32%] sm:px-4">
                      {t.colUser}
                    </th>
                    <th className="hidden px-4 py-2.5 text-start font-semibold whitespace-nowrap sm:table-cell sm:w-[28%]">
                      {t.colJoined}
                    </th>
                    <th className="w-[100px] min-w-[100px] px-2.5 py-2.5 text-start font-semibold whitespace-nowrap sm:w-[22%] sm:min-w-0 sm:px-4">
                      {t.colStatus}
                    </th>
                    <th className="w-[148px] min-w-[148px] px-3 py-2.5 text-end font-semibold whitespace-nowrap sm:w-[18%] sm:min-w-0 sm:px-4">
                      {t.colAction}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-12 text-center text-[#CBD5E1]">
                        <div className="flex flex-col items-center gap-1.5">
                          <IconUsers className="h-5 w-5 text-[#94A3B8]" />
                          <span>{t.noUsersYet}</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map(user => {
                      const isConfirming = confirmingId === user.id;
                      const isBusy = busyId === user.id;
                      const doneForUser = recentDone?.id === user.id ? recentDone.label : null;
                      const buttonLabel = doneForUser
                        ? doneForUser
                        : isConfirming
                          ? user.is_banned
                            ? t.actionConfirmUnban
                            : t.actionConfirmBan
                          : user.is_banned
                            ? t.actionUnban
                            : t.actionBan;

                      // 100% Solid Opaque Hex Button States (Zero Background Bleed on Hover!)
                      const btnClass = doneForUser
                        ? 'min-w-[104px] border-[#C084FC] bg-[#271A42] text-white'
                        : isConfirming
                          ? user.is_banned
                            ? 'min-w-[126px] border-[#C084FC] bg-[#2D1B4D] text-white sm:min-w-[142px]'
                            : 'min-w-[124px] border-[#F87171] bg-[#38151F] text-white sm:min-w-[138px]'
                          : user.is_banned
                            ? 'min-w-[92px] border-[#C084FC]/45 bg-[#1F1633] text-[#E9D5FF] hover:border-[#C084FC] hover:bg-[#2A1D45] hover:text-white sm:min-w-[96px]'
                            : 'min-w-[92px] border-white/[0.14] bg-[#16192A] text-[#F8FAFC] hover:border-white/30 hover:bg-[#1F243C] sm:min-w-[96px]';

                      return (
                        <tr key={user.id} className="transition-colors hover:bg-[#131624]">
                          <td className="max-w-[120px] truncate px-3 py-2.5 sm:max-w-none sm:px-4">
                            <span dir="ltr" className="inline-block font-semibold text-white">
                              {user.username}
                            </span>
                          </td>
                          <td className="hidden truncate px-4 py-2.5 whitespace-nowrap text-[#94A3B8] sm:table-cell">
                            <span className="fluid-caption tabular inline-block font-mono">
                              {formatShortTime(user.created_at, lang)}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap sm:px-4">
                            <span
                              className={`fluid-badge px-2.5 py-0.5 ${
                                user.is_banned ? 'pill-alert' : 'pill-primary'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  user.is_banned ? 'bg-[#F87171]' : 'bg-[#C084FC]'
                                }`}
                              />
                              <span>{user.is_banned ? t.statusBanned : t.statusActive}</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-end whitespace-nowrap sm:px-4">
                            <motion.button
                              type="button"
                              layout={!reduced}
                              transition={ELASTIC_SPRING}
                              disabled={isBusy}
                              aria-busy={isBusy}
                              onClick={() => void handleToggleUserBan(user)}
                              className={`fluid-badge relative inline-flex h-[28px] cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-[7px] border px-2.5 font-semibold transition-colors active:scale-[0.97] disabled:opacity-55 ${btnClass}`}
                            >
                              {doneForUser && (
                                <IconCheck className="check-draw h-3 w-3 shrink-0" strokeWidth={2.2} />
                              )}
                              <span key={buttonLabel}>{buttonLabel}</span>
                              {isConfirming && (
                                <span className="ban-progress-track" aria-hidden="true">
                                  <span
                                    key={`prog-${user.id}-${String(user.is_banned)}`}
                                    className={`ban-progress-fill ${
                                      user.is_banned ? 'bg-[#C084FC]' : 'bg-[#F87171]'
                                    }`}
                                  />
                                </span>
                              )}
                            </motion.button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
