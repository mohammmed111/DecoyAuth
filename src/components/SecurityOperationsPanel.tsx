import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Search, ShieldCheck } from 'lucide-react';
import { useLanguage, type Language } from '@/i18n';
import {
  ApiError,
  banUser,
  unbanUser,
  type ManagedUser,
  type SecurityEvent,
} from '@/lib/api';

type AdminTab = 'breaches' | 'logins' | 'registrations' | 'users';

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
  const [activeTab, setActiveTab] = useState<AdminTab>('breaches');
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

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (doneTimerRef.current) window.clearTimeout(doneTimerRef.current);
    };
  }, []);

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
      setActiveTab(tabs[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="bento-inner relative flex min-h-0 flex-1 flex-col p-[clamp(0.65rem,1vw,1rem)]">
      {/* Unified Toolbar: 2x2 Grid on Mobile (zero clipping), Single Row on md+ */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-white/[0.07] pb-2.5 md:flex-row md:items-center md:justify-between">
        <div
          role="tablist"
          aria-label={t.tabsAriaLabel}
          className="grid grid-cols-2 gap-1.5 md:flex md:items-center md:gap-1"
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
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={e => handleTabKeyDown(e, idx)}
                className={`fluid-caption inline-flex min-h-[32px] min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 font-medium whitespace-nowrap transition-colors sm:gap-1.5 sm:px-2.5 md:shrink-0 ${
                  active
                    ? 'border border-white/[0.14] bg-white/[0.09] text-white'
                    : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  dir="ltr"
                  className={`tabular shrink-0 rounded-md px-1.5 py-0.5 text-[0.7rem] leading-none ${
                    tab.alert
                      ? 'bg-red-500/18 text-red-300'
                      : 'bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Full-width Search on Mobile + Filter Pills Stacked Cleanly Below */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center md:flex-nowrap">
          <div className="relative w-full min-w-0 sm:flex-1 md:w-[clamp(190px,19vw,290px)] md:flex-none">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 start-2.5 z-10 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              aria-label={t.searchPlaceholder}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="glass-input fluid-caption min-h-[34px] py-1.5 ps-8 pe-2.5 sm:min-h-[32px]"
            />
          </div>

          {activeTab === 'users' && (
            <div className="flex w-full shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.08] bg-white/[0.02] p-0.5 sm:w-auto">
              <button
                type="button"
                aria-pressed={!bannedOnly}
                onClick={() => setBannedOnly(false)}
                className={`fluid-caption flex-1 cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors sm:flex-none ${
                  !bannedOnly
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.filterAllUsers}
              </button>
              <button
                type="button"
                aria-pressed={bannedOnly}
                onClick={() => setBannedOnly(true)}
                className={`fluid-caption flex-1 cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors sm:flex-none ${
                  bannedOnly
                    ? 'bg-red-500/20 text-red-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.filterBannedOnly}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Zero-CLS Live Action Feedback Toast Pill */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`pointer-events-none absolute end-3 bottom-3 z-20 max-w-[calc(100%-1.5rem)] transition-opacity duration-150 ${
          feedback ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {feedback && (
          <div className="fluid-caption flex items-center gap-2 rounded-lg border border-white/[0.14] bg-[#0e101c]/95 px-3 py-1.5 text-slate-100 shadow-lg backdrop-blur-md">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                feedback.kind === 'ok' ? 'bg-emerald-400' : 'bg-red-500'
              }`}
            />
            <span className="truncate">{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Scrollable Table Container (Internal vertical + horizontal scroll) */}
      <div
        key={activeTab}
        role="tabpanel"
        id={`ops-panel-${activeTab}`}
        aria-labelledby={`ops-tab-${activeTab}`}
        className="dashboard-table-scroll dark-scroll tab-panel-fade mt-2.5 rounded-lg border border-white/[0.06] bg-white/[0.014]"
      >
        {/* TAB 1: BREACHES */}
        {activeTab === 'breaches' && (
          <table className="bento-table-text w-full min-w-[600px] border-collapse text-start">
            <thead className="glass-table-head fluid-caption sticky top-0 z-10 bg-[#121520]/95 font-medium text-slate-400 backdrop-blur-md">
              <tr className="border-b border-white/[0.06]">
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colTime}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colUser}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colIp}</th>
                <th className="px-3 py-2 text-start font-medium">{t.colDetails}</th>
                <th className="px-3 py-2 text-end font-medium whitespace-nowrap">{t.colStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.045]">
              {breachEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    <div className="flex flex-col items-center gap-1.5">
                      <ShieldCheck aria-hidden="true" className="h-5 w-5 text-emerald-400/80" />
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
                      className="transition-colors hover:bg-white/[0.03]"
                      title={displayDetails}
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-slate-400">
                        <span className="fluid-caption tabular inline-block font-mono">
                          {formatShortTime(ev.created_at, lang)}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium whitespace-nowrap text-slate-100">
                        <span dir="ltr" className="inline-block">
                          {ev.username}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                        <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                          {ev.ip_address}
                        </span>
                      </td>
                      <td
                        dir="auto"
                        className="max-w-[360px] truncate px-3 py-2 text-start text-slate-400"
                      >
                        {displayDetails}
                      </td>
                      <td className="px-3 py-2 text-end whitespace-nowrap">
                        <span
                          className={`glass-pill fluid-badge inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${
                            stillBanned
                              ? 'glass-badge-red border-red-500/25 bg-red-500/12 text-red-300'
                              : 'glass-badge-green border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              stillBanned ? 'bg-red-500' : 'bg-emerald-400'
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

        {/* TAB 2: LOGINS */}
        {activeTab === 'logins' && (
          <table className="bento-table-text w-full min-w-[600px] border-collapse text-start">
            <thead className="glass-table-head fluid-caption sticky top-0 z-10 bg-[#121520]/95 font-medium text-slate-400 backdrop-blur-md">
              <tr className="border-b border-white/[0.06]">
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colTime}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colUser}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colIp}</th>
                <th className="px-3 py-2 text-start font-medium">{t.colDetails}</th>
                <th className="px-3 py-2 text-end font-medium whitespace-nowrap">{t.colStatus}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.045]">
              {loginEvents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    {t.noLoginLogs}
                  </td>
                </tr>
              ) : (
                loginEvents.map(ev => {
                  const isSuccess = ev.event_type === 'LOGIN_SUCCESS';
                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-white/[0.03]"
                      title={ev.details}
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-slate-400">
                        <span className="fluid-caption tabular inline-block font-mono">
                          {formatShortTime(ev.created_at, lang)}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium whitespace-nowrap text-slate-100">
                        <span dir="ltr" className="inline-block">
                          {ev.username}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                        <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                          {ev.ip_address}
                        </span>
                      </td>
                      <td
                        dir="auto"
                        className="max-w-[340px] truncate px-3 py-2 text-start text-slate-400"
                      >
                        {ev.details}
                      </td>
                      <td className="px-3 py-2 text-end whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-200">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              isSuccess ? 'bg-emerald-400' : 'bg-amber-400'
                            }`}
                          />
                          <span className="font-medium">
                            {isSuccess ? t.statusLoginSuccess : t.statusLoginFailed}
                          </span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {/* TAB 3: REGISTRATIONS */}
        {activeTab === 'registrations' && (
          <table className="bento-table-text w-full min-w-[540px] border-collapse text-start">
            <thead className="glass-table-head fluid-caption sticky top-0 z-10 bg-[#121520]/95 font-medium text-slate-400 backdrop-blur-md">
              <tr className="border-b border-white/[0.06]">
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colTime}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colUser}</th>
                <th className="px-3 py-2 text-start font-medium whitespace-nowrap">{t.colIp}</th>
                <th className="px-3 py-2 text-end font-medium whitespace-nowrap">
                  {t.colProtection}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.045]">
              {registrationEvents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    {t.noRegistrationLogs}
                  </td>
                </tr>
              ) : (
                registrationEvents.map(ev => {
                  const user = ev.user_id ? userById.get(ev.user_id) : undefined;
                  const initialized = user ? user.protection_initialized : true;
                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-white/[0.03]"
                      title={ev.details}
                    >
                      <td className="px-3 py-2 whitespace-nowrap text-slate-400">
                        <span className="fluid-caption tabular inline-block font-mono">
                          {formatShortTime(ev.created_at, lang)}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-medium whitespace-nowrap text-slate-100">
                        <span dir="ltr" className="inline-block">
                          {ev.username}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                        <span dir="ltr" className="fluid-caption tabular inline-block font-mono">
                          {ev.ip_address}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-end whitespace-nowrap">
                        <span
                          className={`glass-pill fluid-badge inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${
                            initialized
                              ? 'glass-badge-violet border-violet-400/25 bg-violet-500/12 text-violet-200'
                              : 'border-amber-400/25 bg-amber-500/12 text-amber-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              initialized ? 'bg-emerald-400' : 'bg-amber-400'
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

        {/* TAB 4: USERS & BANNED */}
        {activeTab === 'users' && (
          <table className="bento-table-text w-full border-collapse text-start sm:min-w-[520px]">
            <thead className="glass-table-head fluid-caption sticky top-0 z-10 bg-[#121520]/95 font-medium text-slate-400 backdrop-blur-md">
              <tr className="border-b border-white/[0.06]">
                <th className="px-2.5 py-2 text-start font-medium whitespace-nowrap sm:px-3">
                  {t.colUser}
                </th>
                <th className="hidden px-3 py-2 text-start font-medium whitespace-nowrap sm:table-cell">
                  {t.colJoined}
                </th>
                <th className="px-2 py-2 text-start font-medium whitespace-nowrap sm:px-3">
                  {t.colStatus}
                </th>
                <th className="px-2.5 py-2 text-end font-medium whitespace-nowrap sm:px-3">
                  {t.colAction}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.045]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                    {t.noUsersYet}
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

                  return (
                    <tr key={user.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="max-w-[115px] truncate px-2.5 py-2 sm:max-w-none sm:px-3">
                        <span dir="ltr" className="inline-block font-medium text-slate-100">
                          {user.username}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 whitespace-nowrap text-slate-400 sm:table-cell">
                        <span className="fluid-caption tabular inline-block font-mono">
                          {formatShortTime(user.created_at, lang)}
                        </span>
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap sm:px-3">
                        <span
                          className={`glass-pill fluid-badge inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${
                            user.is_banned
                              ? 'glass-badge-red border-red-500/25 bg-red-500/12 text-red-300'
                              : 'glass-badge-green border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.is_banned ? 'bg-red-500' : 'bg-emerald-400'
                            }`}
                          />
                          <span>{user.is_banned ? t.statusBanned : t.statusActive}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-end whitespace-nowrap sm:px-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-busy={isBusy}
                          onClick={() => void handleToggleUserBan(user)}
                          className={`fluid-badge inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 font-medium transition-colors disabled:opacity-50 ${
                            isConfirming
                              ? user.is_banned
                                ? 'border-emerald-400/55 bg-emerald-500/25 text-emerald-100'
                                : 'border-red-400/55 bg-red-500/22 text-red-100'
                              : user.is_banned
                                ? 'border-emerald-400/25 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22'
                                : 'border-white/[0.11] bg-white/[0.04] text-slate-200 hover:border-white/22 hover:bg-white/[0.09]'
                          }`}
                        >
                          {(doneForUser || (user.is_banned && !isConfirming)) && (
                            <Check aria-hidden="true" className="h-3 w-3" />
                          )}
                          <span>{buttonLabel}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
