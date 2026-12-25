import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { FLUID_EASE } from '@/components/MotionPrimitives';
import { useLanguage, type Language } from '@/i18n';
import type { AnalyticsPoint } from '@/lib/api';

interface GlowLineChartProps {
  data: AnalyticsPoint[];
  loading?: boolean;
}

interface ChartPoint {
  x: number;
  y: number;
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

/**
 * Fritsch-Carlson Monotone Cubic Hermite Spline — smooth curved progression
 * with zero zigzag spikes and zero overshoot below baseline.
 */
function buildMonotonePath(pts: ChartPoint[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    dy[i] = pts[i + 1].y - pts[i].y;
    m[i] = dy[i] / (dx[i] || 1);
  }

  const tangents: number[] = new Array(n);
  tangents[0] = m[0];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] =
        (3 * (dx[i - 1] + dx[i])) /
        ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    }
  }
  tangents[n - 1] = m[n - 2];

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const c1x = pts[i].x + h;
    const c1y = pts[i].y + h * tangents[i];
    const c2x = pts[i + 1].x - h;
    const c2y = pts[i + 1].y - h * tangents[i + 1];
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

// Strict 3-Color 0 · Original Violet Palette for Chart Series
const PRIMARY_SOLID = '#C084FC';
const PRIMARY_SOFT = 'rgba(192, 132, 252, 0.62)';
const NEUTRAL_SLATE = '#94A3B8';
const ALERT_SOLID = '#F87171';
const BASE_SURFACE = '#0A0C14';

export function GlowLineChart({ data, loading = false }: GlowLineChartProps) {
  const { lang, t } = useLanguage();
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 560, height: 150 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const hasData = data.length > 0;

  // Preserve ResizeObserver empty -> populated re-observation fix
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(220, Math.round(rect.width));
      const h = Math.max(100, Math.round(rect.height));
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
    const padRight = 20;
    const padTop = 12;
    const padBottom = 26;
    const plotW = Math.max(80, width - padLeft - padRight);
    const plotH = Math.max(54, height - padTop - padBottom);

    if (data.length === 0) {
      return null;
    }

    const maxVal = Math.max(
      6,
      ...data.map(d => Math.max(d.logins, d.failed, d.registrations, d.breaches))
    );
    const niceMax = Math.ceil(maxVal / 3) * 3;
    const ticks = [0, Math.round(niceMax / 3), Math.round((niceMax * 2) / 3), niceMax];

    const xAt = (i: number) =>
      data.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (data.length - 1)) * plotW;

    const yAt = (v: number) => padTop + plotH - (v / niceMax) * plotH;

    const loginPts = data.map((d, i) => ({ x: xAt(i), y: yAt(d.logins) }));
    const regPts = data.map((d, i) => ({ x: xAt(i), y: yAt(d.registrations) }));
    const failedPts = data.map((d, i) => ({ x: xAt(i), y: yAt(d.failed) }));
    const breachPts = data.map((d, i) => ({ x: xAt(i), y: yAt(d.breaches) }));

    const loginLine = buildMonotonePath(loginPts);
    const regLine = buildMonotonePath(regPts);
    const failedLine = buildMonotonePath(failedPts);
    const breachLine = buildMonotonePath(breachPts);

    const baseY = (padTop + plotH).toFixed(1);
    const firstX = xAt(0).toFixed(1);
    const lastX = xAt(data.length - 1).toFixed(1);

    const loginArea = `${loginLine} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
    const breachArea = `${breachLine} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;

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
      breachArea,
      defaultActive,
    };
  }, [data, size]);

  if (loading) {
    return (
      <div
        className="flex flex-auto flex-col justify-between gap-3 lg:min-h-0 lg:flex-1"
        aria-busy="true"
        aria-label={t.loadingTelemetry}
      >
        <div
          ref={containerRef}
          className="dashboard-chart-box flex flex-col justify-between py-2"
        >
          <div className="h-px w-full bg-white/[0.08]" />
          <div className="h-24 w-full animate-pulse rounded-lg bg-white/[0.04] motion-reduce:animate-none" />
          <div className="h-px w-full bg-white/[0.08]" />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2">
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
        <p className="fluid-caption text-[#94A3B8]">{t.noAnalyticsYet}</p>
      </div>
    );
  }

  const activeIndex = hoveredIndex ?? chart.defaultActive;
  const activePt = chart.pts[activeIndex] ?? chart.pts[0];
  const activeLabel = activePt ? formatAxisLabel(activePt.datum, lang, t.chartToday) : '';
  const revealTargetWidth = Math.max(0, chart.plotW + 24);
  const clipId = `chart-reveal-${uid}`;
  const loginFillId = `login-fill-${uid}`;
  const breachFillId = `breach-fill-${uid}`;

  return (
    <div className="relative flex flex-auto flex-col select-none lg:min-h-0 lg:flex-1">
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
            <linearGradient id={loginFillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PRIMARY_SOLID} stopOpacity="0.22" />
              <stop offset="92%" stopColor={PRIMARY_SOLID} stopOpacity="0" />
            </linearGradient>

            <linearGradient id={breachFillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ALERT_SOLID} stopOpacity="0.16" />
              <stop offset="92%" stopColor={ALERT_SOLID} stopOpacity="0" />
            </linearGradient>

            <clipPath id={clipId}>
              <motion.rect
                x={Math.max(0, chart.padLeft - 8)}
                y={0}
                height={chart.height}
                initial={{ width: reduced ? revealTargetWidth : 0 }}
                animate={{ width: revealTargetWidth }}
                transition={{ duration: reduced ? 0 : 0.72, ease: FLUID_EASE }}
              />
            </clipPath>
          </defs>

          {/* Structured Horizontal Reference Gridlines */}
          {chart.ticks.map(tick => {
            const y = chart.yAt(tick);
            return (
              <g key={tick}>
                <line
                  x1={chart.padLeft}
                  y1={y}
                  x2={chart.width - chart.padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 4'}
                />
                <text
                  x={chart.padLeft - 9}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10.5"
                  className="font-mono"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Ordered Left-to-Right Progressive Spline Reveal */}
          <g clipPath={`url(#${clipId})`}>
            <path d={chart.loginArea} fill={`url(#${loginFillId})`} />
            <path d={chart.breachArea} fill={`url(#${breachFillId})`} />

            <path
              d={chart.loginLine}
              fill="none"
              stroke={PRIMARY_SOLID}
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            <path
              d={chart.regLine}
              fill="none"
              stroke={PRIMARY_SOFT}
              strokeWidth="1.8"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />

            <path
              d={chart.failedLine}
              fill="none"
              stroke={NEUTRAL_SLATE}
              strokeWidth="1.5"
              strokeDasharray="2 3"
              strokeLinecap="round"
            />

            <path
              d={chart.breachLine}
              fill="none"
              stroke={ALERT_SOLID}
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {chart.pts.map((p, i) => (
              <circle
                key={`login-dot-${i}`}
                cx={p.x}
                cy={p.yLogin}
                r={i === activeIndex ? 4.2 : 2.6}
                fill={PRIMARY_SOLID}
                stroke={BASE_SURFACE}
                strokeWidth="1.5"
              />
            ))}

            {chart.pts.map(
              (p, i) =>
                p.datum.breaches > 0 && (
                  <circle
                    key={`breach-dot-${i}`}
                    cx={p.x}
                    cy={p.yBreach}
                    r={i === activeIndex ? 4.4 : 3.2}
                    fill={ALERT_SOLID}
                    stroke={BASE_SURFACE}
                    strokeWidth="1.5"
                  />
                )
            )}
          </g>

          {/* Active Inspection Guide & Markers */}
          {activePt && (
            <>
              <line
                x1={activePt.x}
                y1={chart.padTop}
                x2={activePt.x}
                y2={chart.padTop + chart.plotH}
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yReg}
                r="3.4"
                fill={PRIMARY_SOFT}
                stroke={BASE_SURFACE}
                strokeWidth="1.5"
              />
              <circle
                cx={activePt.x}
                cy={activePt.yFailed}
                r="3.2"
                fill={NEUTRAL_SLATE}
                stroke={BASE_SURFACE}
                strokeWidth="1.5"
              />
            </>
          )}

          {/* Non-Overlapping EN & AR (ar-u-nu-latn) X-Axis Date Labels */}
          {chart.pts.map((p, i) => {
            const isCompact = chart.width < 430 && chart.pts.length > 4;
            const showTick =
              !isCompact || i === 0 || i === chart.pts.length - 1 || i % 2 === 0;
            if (!showTick) return null;
            const anchor =
              i === 0 ? 'start' : i === chart.pts.length - 1 ? 'end' : 'middle';
            const labelX =
              i === 0
                ? chart.padLeft
                : i === chart.pts.length - 1
                  ? chart.width - chart.padRight
                  : p.x;
            return (
              <text
                key={`x-${i}`}
                x={labelX}
                y={chart.height - 5}
                textAnchor={anchor}
                fill={i === activeIndex ? '#F8FAFC' : '#94A3B8'}
                fontSize="11"
                fontWeight={i === activeIndex ? 600 : 400}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {formatAxisLabel(p.datum, lang, t.chartToday)}
              </text>
            );
          })}

          {/* Pointer Hit Targets */}
          {chart.pts.map((p, i) => {
            const sliceW = chart.plotW / Math.max(1, chart.pts.length);
            return (
              <rect
                key={`hit-${i}`}
                x={p.x - sliceW / 2}
                y={chart.padTop - 4}
                width={sliceW}
                height={chart.plotH + 22}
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

      {/* Strict 3-Color Legend Bar */}
      {activePt && (
        <div className="fluid-caption tabular mt-1.5 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2 text-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[2px] w-3 rounded-sm"
                style={{ backgroundColor: PRIMARY_SOLID }}
              />
              <span>
                {t.chartLogins}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.logins}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0 w-3 border-t-2 border-dashed"
                style={{ borderColor: PRIMARY_SOFT }}
              />
              <span>
                {t.chartRegistrations}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.registrations}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0 w-3 border-t-2 border-dotted"
                style={{ borderColor: NEUTRAL_SLATE }}
              />
              <span>
                {t.chartFailed}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.failed}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-[2px] w-3 rounded-sm"
                style={{ backgroundColor: ALERT_SOLID }}
              />
              <span>
                {t.chartBreaches}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.breaches}
                </strong>
              </span>
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#94A3B8]">{activeLabel}</span>
        </div>
      )}
    </div>
  );
}
