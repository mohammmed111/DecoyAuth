import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import type { AnalyticsPoint } from '@/lib/api';

interface GlowLineChartProps {
  data: AnalyticsPoint[];
}

export function GlowLineChart({ data }: GlowLineChartProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 560, height: 175 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(140, Math.round(rect.height));
      setSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const chart = useMemo(() => {
    const { width, height } = size;
    const padLeft = 32;
    const padRight = 16;
    const padTop = 14;
    const padBottom = 24;
    const plotW = Math.max(100, width - padLeft - padRight);
    const plotH = Math.max(76, height - padTop - padBottom);

    const safeData =
      data.length > 0
        ? data
        : [
            { date: '', label: 'D-6', registrations: 1, logins: 2, failed: 0, breaches: 0, total: 3 },
            { date: '', label: 'Today', registrations: 1, logins: 3, failed: 1, breaches: 1, total: 6 },
          ];

    const maxVal = Math.max(
      4,
      ...safeData.map(d => Math.max(d.logins + d.failed, d.registrations, d.breaches))
    );
    const niceMax = Math.ceil(maxVal / 2) * 2;
    const ticks = [0, Math.round(niceMax / 2), niceMax];

    const xAt = (i: number) =>
      safeData.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (safeData.length - 1)) * plotW;

    const yAt = (v: number) => padTop + plotH - (v / niceMax) * plotH;

    const toPath = (values: number[]) =>
      values
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
        .join(' ');

    const loginValues = safeData.map(d => d.logins);
    const regValues = safeData.map(d => d.registrations);
    const breachValues = safeData.map(d => d.breaches);

    const loginLine = toPath(loginValues);
    const regLine = toPath(regValues);
    const breachLine = toPath(breachValues);

    const loginArea = `${loginLine} L ${xAt(safeData.length - 1).toFixed(1)} ${(
      padTop + plotH
    ).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const pts = safeData.map((d, i) => ({
      x: xAt(i),
      yLogin: yAt(d.logins),
      yReg: yAt(d.registrations),
      yBreach: yAt(d.breaches),
      datum: d,
    }));

    let defaultActive = Math.max(0, pts.length - 1);
    let bestScore = -1;
    safeData.forEach((d, i) => {
      const score = d.breaches * 5 + d.logins + d.registrations * 2 + i * 0.25;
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
      breachLine,
      defaultActive,
    };
  }, [data, size]);

  const activeIndex = hoveredIndex ?? chart.defaultActive;
  const activePt = chart.pts[activeIndex] ?? chart.pts[0];
  const displayLabel = (label: string) => (label === 'Today' ? t.chartToday : label);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col select-none">
      <div ref={containerRef} dir="ltr" className="bento-chart-height w-full">
        <svg
          width={chart.width}
          height={chart.height}
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Registrations, logins, and detected breaches over time"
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
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="10.5"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Logins area + glowing line */}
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

          {/* Registrations line */}
          <path
            d={chart.regLine}
            fill="none"
            stroke="url(#regStroke)"
            strokeWidth="1.9"
            strokeDasharray="4 3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Breaches glowing line */}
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

          {/* Highlight points where breaches occurred */}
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
                stroke="rgba(255,255,255,0.1)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle cx={activePt.x} cy={activePt.yLogin} r="4" fill="#34D399" stroke="#0D0F17" strokeWidth="1.5" />
              <circle cx={activePt.x} cy={activePt.yReg} r="3.5" fill="#A78BFA" stroke="#0D0F17" strokeWidth="1.5" />
              <circle cx={activePt.x} cy={activePt.yBreach} r="4" fill="#F87171" stroke="#0D0F17" strokeWidth="1.5" />
            </>
          )}

          {chart.pts.map((p, i) => (
            <text
              key={`x-${i}`}
              x={p.x}
              y={chart.height - 5}
              textAnchor="middle"
              fill={i === activeIndex ? '#E2E8F0' : '#64748B'}
              fontSize="10.5"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {displayLabel(p.datum.label)}
            </text>
          ))}

          {chart.pts.map((p, i) => {
            const sliceW = chart.plotW / Math.max(1, chart.pts.length);
            return (
              <rect
                key={`hit-${i}`}
                x={p.x - sliceW / 2}
                y={chart.padTop - 4}
                width={sliceW}
                height={chart.plotH + 12}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(i)}
              />
            );
          })}
        </svg>
      </div>

      {activePt && (
        <div className="tabular mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11.5px] text-slate-400">
          <div className="flex flex-wrap items-center gap-3.5">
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
          <span className="text-[11px] text-slate-400">{displayLabel(activePt.datum.label)}</span>
        </div>
      )}
    </div>
  );
}
