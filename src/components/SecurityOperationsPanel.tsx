import { useState, type FormEvent } from 'react';
import { Check, Cpu, Eye, EyeOff, Flame, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useLanguage } from '@/i18n';
import {
  ApiError,
  banUser,
  simulateBreach,
  simulateGenerate,
  unbanRecord,
  unbanUser,
  type BanRecord,
  type ManagedUser,
  type SecurityEvent,
  type SimulateBreachResponse,
  type SimulateGenerateResponse,
} from '@/lib/api';

type OperationsTab = 'events' | 'users' | 'bans' | 'simulator';

interface SecurityOperationsPanelProps {
  events: SecurityEvent[];
  users: ManagedUser[];
  bans: BanRecord[];
  eventFilter: string;
  eventSearch: string;
  onEventFilterChange: (filter: string) => void;
  onEventSearchChange: (search: string) => void;
  onDataMutated: () => Promise<void>;
}

function formatShortTime(iso: string) {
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

export function SecurityOperationsPanel({
  events,
  users,
  bans,
  eventFilter,
  eventSearch,
  onEventFilterChange,
  onEventSearchChange,
  onDataMutated,
}: SecurityOperationsPanelProps) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<OperationsTab>('events');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Simulator state
  const [simPassword, setSimPassword] = useState('Secure@2026');
  const [simModel, setSimModel] = useState<'LSTM' | 'RNN'>('LSTM');
  const [simGenResult, setSimGenResult] = useState<SimulateGenerateResponse | null>(null);
  const [revealSugarword, setRevealSugarword] = useState(true);
  const [simGenerating, setSimGenerating] = useState(false);

  const [breachTargetUser, setBreachTargetUser] = useState('');
  const [breachIp, setBreachIp] = useState('185.220.101.99');
  const [simBreaching, setSimBreaching] = useState(false);
  const [breachResult, setBreachResult] = useState<SimulateBreachResponse | null>(null);

  const effectiveTargetUser =
    breachTargetUser || users.find(u => !u.is_banned)?.username || users[0]?.username || '';

  const eventFilters = [
    { label: t.filterAll, value: 'All' },
    { label: t.filterBreaches, value: 'HONEYWORD_BREACH' },
    { label: t.filterFailed, value: 'FAILED_LOGIN' },
    { label: t.filterSuccess, value: 'LOGIN_SUCCESS' },
    { label: t.filterRegistered, value: 'USER_REGISTERED' },
  ];

  const eventMeta: Record<string, { label: string; dot: string }> = {
    HONEYWORD_BREACH: { label: t.statusBreach, dot: 'bg-red-500' },
    FAILED_LOGIN: { label: t.statusFailed, dot: 'bg-amber-400' },
    LOGIN_SUCCESS: { label: t.statusSuccess, dot: 'bg-emerald-400' },
    USER_REGISTERED: { label: t.statusRegistered, dot: 'bg-slate-400' },
    BLOCKED_ACCESS: { label: t.statusBlocked, dot: 'bg-amber-400' },
    USER_BANNED: { label: t.statusBannedEvent, dot: 'bg-red-500' },
    USER_UNBANNED: { label: t.statusUnbannedEvent, dot: 'bg-emerald-400' },
  };

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback(prev => (prev?.text === text ? null : prev));
    }, 3800);
  };

  const handleToggleUserBan = async (user: ManagedUser) => {
    setBusyId(`user-${user.id}`);
    try {
      const res = user.is_banned ? await unbanUser(user.id) : await banUser(user.id);
      showNotice('ok', res.message);
      await onDataMutated();
    } catch (err) {
      showNotice('err', err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnbanRecord = async (ban: BanRecord) => {
    setBusyId(`ban-${ban.id}`);
    try {
      const res = await unbanRecord(ban.id);
      showNotice('ok', res.message);
      await onDataMutated();
    } catch (err) {
      showNotice('err', err instanceof ApiError ? err.message : 'Unable to lift ban');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateSweetwords = async (e: FormEvent) => {
    e.preventDefault();
    if (!simPassword.trim()) return;
    setSimGenerating(true);
    try {
      const res = await simulateGenerate({ password: simPassword, model_type: simModel });
      setSimGenResult(res);
    } catch (err) {
      showNotice('err', err instanceof ApiError ? err.message : 'Generation failed');
    } finally {
      setSimGenerating(false);
    }
  };

  const handleTriggerBreach = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveTargetUser) return;
    setSimBreaching(true);
    try {
      const res = await simulateBreach({
        username: effectiveTargetUser,
        ip_address: breachIp.trim() || '185.220.101.99',
      });
      setBreachResult(res);
      showNotice('ok', t.breachAlertFormatted(res.username));
      await onDataMutated();
    } catch (err) {
      showNotice('err', err instanceof ApiError ? err.message : 'Breach simulation failed');
    } finally {
      setSimBreaching(false);
    }
  };

  const tabs: { id: OperationsTab; label: string; count?: number }[] = [
    { id: 'events', label: t.tabEvents, count: events.length },
    { id: 'users', label: t.tabUsers, count: users.length },
    { id: 'bans', label: t.tabBanned, count: bans.length },
    { id: 'simulator', label: t.tabSimulator },
  ];

  return (
    <div className="bento-inner flex min-h-0 flex-1 flex-col p-4 sm:p-5">
      {/* Single-Row Tab Bar */}
      <div className="flex shrink-0 items-center gap-1 border-b border-white/[0.07] pb-3">
        {tabs.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[clamp(0.78rem,0.86vw,0.9rem)] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border border-white/[0.13] bg-white/[0.08] text-white'
                  : 'border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  dir="ltr"
                  className="tabular rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] leading-none text-slate-400"
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Subtle status notice */}
      {feedback && (
        <div className="bento-table-text mt-3 flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-slate-200">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              feedback.kind === 'ok' ? 'bg-emerald-400' : 'bg-red-500'
            }`}
          />
          <span className="truncate">{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: EVENTS */}
      {activeTab === 'events' && (
        <div className="mt-3.5 flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={eventSearch}
                onChange={e => onEventSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="glass-input bento-table-text py-1.5 ps-8.5 pe-3"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {eventFilters.map(filter => {
                const selected = eventFilter === filter.value;
                return (
                  <button
                    key={filter.value}
                    type="button"
                    onClick={() => onEventFilterChange(filter.value)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      selected
                        ? 'border-white/15 bg-white/[0.1] text-white'
                        : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ops-scroll-host">
            <div className="ops-scroll-viewport dark-scroll rounded-lg border border-white/[0.06] bg-white/[0.014]">
              <table className="bento-table-text w-full border-collapse text-start">
                <thead className="sticky top-0 z-10 bg-[#121520]/95 text-[11.5px] font-medium text-slate-400 backdrop-blur-md">
                  <tr className="h-9 border-b border-white/[0.06]">
                    <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                      {t.colTime}
                    </th>
                    <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                      {t.colUser}
                    </th>
                    <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                      {t.colIp}
                    </th>
                    <th className="px-3.5 py-2 text-end font-medium whitespace-nowrap">
                      {t.colStatus}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.045]">
                  {events.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-slate-400">
                        {t.noEventsFound}
                      </td>
                    </tr>
                  ) : (
                    events.map(ev => {
                      const meta = eventMeta[ev.event_type] ?? {
                        label: ev.event_type,
                        dot: 'bg-slate-400',
                      };
                      return (
                        <tr
                          key={ev.id}
                          className="h-9 snap-start transition-colors hover:bg-white/[0.03]"
                          title={ev.details}
                        >
                          <td className="px-3.5 py-2 text-[0.8rem] whitespace-nowrap text-slate-400">
                            <span dir="ltr" className="tabular inline-block font-mono">
                              {formatShortTime(ev.timestamp)}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 font-medium whitespace-nowrap text-slate-100">
                            <span dir="ltr" className="inline-block">
                              {ev.username}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-[0.8rem] whitespace-nowrap text-slate-400">
                            <span dir="ltr" className="tabular inline-block font-mono">
                              {ev.ip_address}
                            </span>
                          </td>
                          <td className="px-3.5 py-2 text-end whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-slate-200">
                              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
                              <span className="font-medium">{meta.label}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS */}
      {activeTab === 'users' && (
        <div className="ops-scroll-host mt-3.5">
          <div className="ops-scroll-viewport dark-scroll rounded-lg border border-white/[0.06] bg-white/[0.014]">
            <table className="bento-table-text w-full border-collapse text-start">
              <thead className="sticky top-0 z-10 bg-[#121520]/95 text-[11.5px] font-medium text-slate-400 backdrop-blur-md">
                <tr className="h-9 border-b border-white/[0.06]">
                  <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                    {t.colAccount}
                  </th>
                  <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                    {t.colJoined}
                  </th>
                  <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                    {t.colModel}
                  </th>
                  <th className="px-3.5 py-2 text-start font-medium whitespace-nowrap">
                    {t.colStatus}
                  </th>
                  <th className="px-3.5 py-2 text-end font-medium whitespace-nowrap">
                    {t.colAction}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.045]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                      {t.noUsersYet}
                    </td>
                  </tr>
                ) : (
                  users.map(user => (
                    <tr
                      key={user.id}
                      className="snap-start transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="px-3.5 py-2.5">
                        <div dir="ltr" className="inline-block font-medium text-slate-100">
                          {user.username}
                        </div>
                        <div dir="ltr" className="text-xs text-slate-400">
                          {user.email}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-[0.8rem] whitespace-nowrap text-slate-400">
                        <span dir="ltr" className="tabular inline-block font-mono">
                          {formatShortTime(user.created_at)}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          dir="ltr"
                          className="inline-flex items-center rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                        >
                          {user.model_type}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-2 text-slate-200">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.is_banned ? 'bg-red-500' : 'bg-emerald-400'
                            }`}
                          />
                          <span>{user.is_banned ? t.statusBanned : t.statusActive}</span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-end whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === `user-${user.id}`}
                          onClick={() => handleToggleUserBan(user)}
                          className="cursor-pointer rounded-md border border-white/[0.11] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-white/22 hover:bg-white/[0.09] disabled:opacity-50"
                        >
                          {user.is_banned ? t.actionUnban : t.actionBan}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BANNED */}
      {activeTab === 'bans' && (
        <div className="ops-scroll-host mt-3.5">
          <div className="ops-scroll-viewport dark-scroll space-y-2.5 pe-0.5">
            {bans.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.014] py-14 text-center">
                <ShieldCheck className="mb-2.5 h-6 w-6 text-slate-400" />
                <p className="bento-table-text font-medium text-slate-200">{t.noActiveBans}</p>
                <p className="mt-1 text-xs text-slate-400">{t.noActiveBansDesc}</p>
              </div>
            ) : (
              bans.map(ban => (
                <div
                  key={ban.id}
                  className="flex snap-start flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-100">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        {ban.username ? (
                          <span dir="ltr">{ban.username}</span>
                        ) : (
                          <span>{t.ipBlock}</span>
                        )}
                      </span>
                      {ban.ip_address && (
                        <span
                          dir="ltr"
                          className="tabular rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11.5px] text-slate-300"
                        >
                          {ban.ip_address}
                        </span>
                      )}
                      <span dir="ltr" className="tabular font-mono text-xs text-slate-400">
                        {formatShortTime(ban.banned_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{ban.reason}</p>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === `ban-${ban.id}`}
                    onClick={() => handleUnbanRecord(ban)}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-white/25 hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t.actionUnban}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SIMULATOR */}
      {activeTab === 'simulator' && (
        <div className="ops-scroll-host mt-3.5">
          <div className="ops-scroll-viewport dark-scroll space-y-3.5 pe-0.5">
          {/* Live Honeyword Generator */}
          <form
            onSubmit={handleGenerateSweetwords}
            className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-100">
                <Sparkles className="h-3.5 w-3.5 text-slate-400" />
                {t.simGenTitle}
              </span>
              <div
                dir="ltr"
                className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.02] p-0.5"
              >
                {(['LSTM', 'RNN'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSimModel(m)}
                    className={`cursor-pointer rounded-md px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                      simModel === m
                        ? 'bg-white/[0.12] text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={simPassword}
                onChange={e => setSimPassword(e.target.value)}
                placeholder={t.simPasswordPlaceholder}
                className="glass-input bento-table-text flex-1 px-3 py-1.5 font-mono"
              />
              <button
                type="submit"
                disabled={simGenerating}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.09] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.15] disabled:opacity-50"
              >
                <Cpu className="h-3.5 w-3.5" />
                {simGenerating ? t.simGenerating : t.simGenerate19}
              </button>
            </div>

            {simGenResult && (
              <div className="mt-3.5">
                <div className="tabular mb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span dir="ltr" className="font-mono">
                    {simGenResult.model_type} · {simGenResult.latency_ms}ms · {t.simSugarword} #
                    {revealSugarword ? simGenResult.sugarword_index : '••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevealSugarword(v => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-slate-300 hover:text-white"
                  >
                    {revealSugarword ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> {t.simHideReal}
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> {t.simRevealReal}
                      </>
                    )}
                  </button>
                </div>
                <div dir="ltr" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {simGenResult.sweetwords.map(sw => (
                    <div
                      key={sw.index}
                      className={`tabular truncate rounded-md border px-2 py-1 font-mono text-[11.5px] ${
                        sw.is_sugarword && revealSugarword
                          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                          : 'border-white/[0.07] bg-white/[0.025] text-slate-300'
                      }`}
                      title={`#${sw.index}: ${sw.value}`}
                    >
                      <span className="me-1 text-slate-500">{sw.index}:</span>
                      {sw.value}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>

          {/* Simulate Honeyword Breach */}
          <form
            onSubmit={handleTriggerBreach}
            className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-100">
                <Flame className="h-3.5 w-3.5 text-slate-400" />
                {t.simBreachTitle}
              </span>
              <span className="text-xs text-slate-400">{t.simLiveDefense}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={effectiveTargetUser}
                onChange={e => setBreachTargetUser(e.target.value)}
                className="glass-input bento-table-text px-3 py-1.5"
              >
                {users.map(u => (
                  <option key={u.id} value={u.username} className="bg-[#0D0F17] text-slate-100">
                    {u.username} ({u.is_banned ? t.statusBanned : t.statusActive} · {u.model_type})
                  </option>
                ))}
              </select>

              <input
                type="text"
                dir="ltr"
                value={breachIp}
                onChange={e => setBreachIp(e.target.value)}
                placeholder={t.simIpPlaceholder}
                className="glass-input bento-table-text tabular px-3 py-1.5 font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={simBreaching || !effectiveTargetUser}
              className="mt-2.5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.08] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.14] disabled:opacity-50"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
              {simBreaching ? t.simTriggering : t.simTriggerBtn}
            </button>

            {breachResult && (
              <div className="tabular mt-3 grid grid-cols-1 gap-3 rounded-lg border border-white/[0.08] bg-white/[0.025] p-3 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-[11px] text-slate-400">{t.simAttackerReceives}</span>
                  <p dir="ltr" className="mt-0.5 font-mono text-slate-200">
                    401 · &ldquo;{breachResult.attacker_response}&rdquo;
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400">{t.simHoneycheckerAction}</span>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-slate-200">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" />
                    <span dir="ltr" className="font-mono">
                      #{breachResult.matched_index} ≠ #{breachResult.sugarword_index}
                    </span>
                    <span>· {t.simAutoBanned}</span>
                  </p>
                </div>
              </div>
            )}
          </form>
          </div>
        </div>
      )}
    </div>
  );
}
