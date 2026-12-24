import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage, type Language } from '@/i18n';
import type { AnalyticsPoint } from '@/lib/api';

interface GlowLineChartProps {
  data: AnalyticsPoint[];
  loading?: boolean;
}

function formatAxisLabel(point: AnalyticsPoint, lang: Language, todayLabel: string) {
  if (point.label === 'Today') return todayLabel;
  if (point.date) {
    const parsed = new Date(`${point.date}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
        month: 'short',
        day: 'numeric',
      });
    }
  }
  return point.label;
}

export function GlowLineChart({ data, loading = false }: GlowLineChartProps) {
  const { lang, t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 560, height: 150 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const hasData = data.length > 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(220, Math.round(rect.width));
      const h = Math.max(96, Math.round(rect.height));
      setSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, hasData]);

  const chart = useMemo(() => {
    const { width, height } = size;
    const padLeft = 32;
    const padRight = 16;
    const padTop = 10;
    const padBottom = 24;
    const plotW = Math.max(80, width - padLeft - padRight);
    const plotH = Math.max(52, height - padTop - padBottom);

    if (data.length === 0) {
      return null;
    }

    const maxVal = Math.max(
      4,
      ...data.map(d => Math.max(d.logins, d.failed, d.registrations, d.breaches))
    );
    const niceMax = Math.ceil(maxVal / 2) * 2;
    const ticks = [0, Math.round(niceMax / 2), niceMax];

    const xAt = (i: number) =>
      data.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (data.length - 1)) * plotW;

    const yAt = (v: number) => padTop + plotH - (v / niceMax) * plotH;

    const toPath = (values: number[]) =>
      values
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
        .join(' ');

    const loginLine = toPath(data.map(d => d.logins));
    const regLine = toPath(data.map(d => d.registrations));
    const failedLine = toPath(data.map(d => d.failed));
    const breachLine = toPath(data.map(d => d.breaches));

    const loginArea = `${loginLine} L ${xAt(data.length - 1).toFixed(1)} ${(
      padTop + plotH
    ).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const pts = data.map((d, i) => ({
      x: xAt(i),
      yLogin: yAt(d.logins),
      yReg: yAt(d.registrations),
      yFailed: yAt(d.failed),
      yBreach: yAt(d.breaches),
      datum: d,
    }));

    let defaultActive = Math.max(0, pts.length - 1);
    let bestScore = -1;
    data.forEach((d, i) => {
      const score = d.breaches * 5 + d.logins + d.registrations * 2 + d.failed + i * 0.25;
      if (score >= bestScore) {
        bestScore = score;
        defaultActive = i;
      }
    });

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      ticks,
      yAt,
      pts,
      loginLine,
      loginArea,
      regLine,
      failedLine,
      breachLine,
      defaultActive,
    };
  }, [data, size]);

  if (loading) {
    return (
      <div
        className="flex min-h-0 flex-1 flex-col justify-between gap-3"
        aria-busy="true"
        aria-label={t.loadingTelemetry}
      >
        <div
          ref={containerRef}
          className="dashboard-chart-box flex flex-col justify-between py-2"
        >
          <div className="h-px w-full bg-white/[0.06]" />
          <div className="h-24 w-full animate-pulse rounded-lg bg-white/[0.04] motion-reduce:animate-none" />
          <div className="h-px w-full bg-white/[0.06]" />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
          <div className="h-3.5 w-48 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
          <div className="h-3.5 w-14 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  if (!chart) {
    return (
      <div
        ref={containerRef}
        className="dashboard-chart-box flex items-center justify-center px-4 text-center"
      >
        <p className="fluid-caption text-slate-400">{t.noAnalyticsYet}</p>
      </div>
    );
  }

  const activeIndex = hoveredIndex ?? chart.defaultActive;
  const activePt = chart.pts[activeIndex] ?? chart.pts[0];
  const activeLabel = activePt ? formatAxisLabel(activePt.datum, lang, t.chartToday) : '';

  return (
    <div className="relative flex min-h-0 flex-1 flex-col select-none">
      <div ref={containerRef} dir="ltr" className="dashboard-chart-box">
        <svg
          width={chart.width}
          height={chart.height}
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="block h-full w-full overflow-visible"
          role="img"
          aria-label={t.activityChartHeading}
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            <linearGradient id="loginStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>

            <linearGradient id="loginFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.16" />
              <stop offset="75%" stopColor="#10B981" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="regStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#A78BFA" />
            </linearGradient>

            <linearGradient id="failedStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#FBBF24" />
            </linearGradient>

            <linearGradient id="breachStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#F87171" />
            </linearGradient>

            <filter id="lineGlow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {chart.ticks.map(tick => {
            const y = chart.yAt(tick);
            return (
              <g key={tick}>
                <line
                  x1={chart.padLeft}
                  y1={y}
                  x2={chart.width - chart.padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="1"
                />
                <text
                  x={chart.padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="11.5"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <path d={chart.loginArea} fill="url(#loginFill)" />
          <path
            d={chart.loginLine}
            fill="none"
            stroke="#10B981"
            strokeWidth="3.2"
            strokeOpacity="0.28"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#lineGlow)"
          />
          <path
            d={chart.loginLine}
            fill="none"
            stroke="url(#loginStroke)"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <path
            d={chart.regLine}
            fill="none"
            stroke="url(#regStroke)"
            strokeWidth="1.9"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <path
            d={chart.failedLine}
            fill="none"
            stroke="url(#failedStroke)"
            strokeWidth="1.7"
            strokeDasharray="2 3"
            strokeOpacity="0.9"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <path
            d={chart.breachLine}
            fill="none"
            stroke="#EF4444"
            strokeWidth="3.2"
            strokeOpacity="0.34"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#lineGlow)"
          />
          <path
            d={chart.breachLine}
            fill="none"
            stroke="url(#breachStroke)"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {chart.pts.map(
            (p, i) =>
              p.datum.breaches > 0 && (
                <circle
                  key={`breach-dot-${i}`}
                  cx={p.x}
                  cy={p.yBreach}
                  r="3.5"
                  fill="#EF4444"
                  stroke="#0D0F17"
                  strokeWidth="1.5"
                />
              )
          )}

          {activePt && (
            <>
              <line
                x1={activePt.x}
                y1={chart.padTop}
                x2={activePt.x}
                y2={chart.padTop + chart.plotH}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yLogin}
                r="4"
                fill="#34D399"
                stroke="#0D0F17"
                strokeWidth="1.5"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yReg}
                r="3.5"
                fill="#A78BFA"
                stroke="#0D0F17"
                strokeWidth="1.5"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yFailed}
                r="3.5"
                fill="#FBBF24"
                stroke="#0D0F17"
                strokeWidth="1.5"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yBreach}
                r="4"
                fill="#F87171"
                stroke="#0D0F17"
                strokeWidth="1.5"
              />
            </>
          )}

          {chart.pts.map((p, i) => {
            const isCompact = chart.width < 430 && chart.pts.length > 4;
            const showTick =
              !isCompact || i === 0 || i === chart.pts.length - 1 || i % 2 === 0;
            if (!showTick) return null;
            return (
              <text
                key={`x-${i}`}
                x={p.x}
                y={chart.height - 4}
                textAnchor={
                  isCompact && i === 0
                    ? 'start'
                    : isCompact && i === chart.pts.length - 1
                      ? 'end'
                      : 'middle'
                }
                fill={i === activeIndex ? '#F8FAFC' : '#94A3B8'}
                fontSize="11.5"
                fontWeight={i === activeIndex ? 600 : 400}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatAxisLabel(p.datum, lang, t.chartToday)}
              </text>
            );
          })}

          {chart.pts.map((p, i) => {
            const sliceW = chart.plotW / Math.max(1, chart.pts.length);
            return (
              <rect
                key={`hit-${i}`}
                x={p.x - sliceW / 2}
                y={chart.padTop - 4}
                width={sliceW}
                height={chart.plotH + 14}
                fill="transparent"
                className="cursor-pointer"
                onPointerEnter={() => setHoveredIndex(i)}
                onPointerDown={() => setHoveredIndex(i)}
                onClick={() => setHoveredIndex(i)}
              />
            );
          })}
        </svg>
      </div>

      {activePt && (
        <div className="fluid-caption tabular mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              <span>
                {t.chartRegistrations}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.registrations}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>
                {t.chartLogins}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.logins}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              <span>
                {t.chartFailed}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.failed}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
              <span>
                {t.chartBreaches}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.breaches}
                </strong>
              </span>
            </span>
          </div>
          <span className="text-slate-300">{activeLabel}</span>
        </div>
      )}
    </div>
  );
}
