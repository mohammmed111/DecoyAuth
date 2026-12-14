import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import type { AnalyticsPoint } from '@/lib/api';

interface GlowLineChartProps {
  data: AnalyticsPoint[];
}

export function GlowLineChart({ data }: GlowLineChartProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 560, height: 150 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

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
  }, []);

  const chart = useMemo(() => {
    const { width, height } = size;
    const padLeft = 32;
    const padRight = 14;
    const padTop = 10;
    const padBottom = 22;
    const plotW = Math.max(80, width - padLeft - padRight);
    const plotH = Math.max(52, height - padTop - padBottom);
    const baseY = padTop + plotH;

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

    const toLine = (values: number[]) =>
      values
        .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`)
        .join(' ');

    const toArea = (line: string) =>
      `${line} L ${xAt(safeData.length - 1).toFixed(1)} ${baseY.toFixed(1)} L ${xAt(0).toFixed(1)} ${baseY.toFixed(1)} Z`;

    const loginLine = toLine(safeData.map(d => d.logins));
    const regLine = toLine(safeData.map(d => d.registrations));
    const breachLine = toLine(safeData.map(d => d.breaches));

    const loginArea = toArea(loginLine);
    const regArea = toArea(regLine);
    const breachArea = toArea(breachLine);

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
      regArea,
      breachLine,
      breachArea,
      defaultActive,
    };
  }, [data, size]);

  const activeIndex = hoveredIndex ?? chart.defaultActive;
  const activePt = chart.pts[activeIndex] ?? chart.pts[0];
  const displayLabel = (label: string) => (label === 'Today' ? t.chartToday : label);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col select-none">
      <div ref={containerRef} dir="ltr" className="dashboard-chart-box">
        <svg
          width={chart.width}
          height={chart.height}
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="block h-full w-full overflow-visible"
          role="img"
          aria-label="Registrations, logins, and detected breaches over time"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            {/* Registrations — Ice Cyan (#38BDF8) */}
            <linearGradient id="regStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
            <linearGradient id="regFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
              <stop offset="75%" stopColor="#38BDF8" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>

            {/* Successful Logins — Emerald (#10B981) */}
            <linearGradient id="loginStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
            <linearGradient id="loginFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
              <stop offset="75%" stopColor="#10B981" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </linearGradient>

            {/* Detected Breaches — Rose Red (#F43F5E) */}
            <linearGradient id="breachStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
            <linearGradient id="breachFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.22" />
              <stop offset="75%" stopColor="#F43F5E" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
            </linearGradient>

            <filter id="lineGlow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle projector-readable horizontal gridlines & Y-axis ticks */}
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
                />
                <text
                  x={chart.padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="rgba(226, 232, 248, 0.72)"
                  fontSize="11"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Translucent vertical Area Gradient Fills beneath each curve */}
          <path d={chart.loginArea} fill="url(#loginFill)" />
          <path d={chart.regArea} fill="url(#regFill)" />
          <path d={chart.breachArea} fill="url(#breachFill)" />

          {/* Successful Logins line (Emerald) */}
          <path
            d={chart.loginLine}
            fill="none"
            stroke="#10B981"
            strokeWidth="3.2"
            strokeOpacity="0.30"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#lineGlow)"
          />
          <path
            d={chart.loginLine}
            fill="none"
            stroke="url(#loginStroke)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Registrations line (Ice Cyan) */}
          <path
            d={chart.regLine}
            fill="none"
            stroke="#38BDF8"
            strokeWidth="3"
            strokeOpacity="0.28"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#lineGlow)"
          />
          <path
            d={chart.regLine}
            fill="none"
            stroke="url(#regStroke)"
            strokeWidth="2.1"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Detected Breaches line (Rose Red) */}
          <path
            d={chart.breachLine}
            fill="none"
            stroke="#F43F5E"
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
            strokeWidth="2.2"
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
                  r="3.8"
                  fill="#F43F5E"
                  stroke="#0A0C16"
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
                stroke="rgba(186, 230, 253, 0.22)"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <circle cx={activePt.x} cy={activePt.yLogin} r="4.2" fill="#10B981" stroke="#0A0C16" strokeWidth="1.5" />
              <circle cx={activePt.x} cy={activePt.yReg} r="4.2" fill="#38BDF8" stroke="#0A0C16" strokeWidth="1.5" />
              <circle cx={activePt.x} cy={activePt.yBreach} r="4.2" fill="#F43F5E" stroke="#0A0C16" strokeWidth="1.5" />
            </>
          )}

          {chart.pts.map((p, i) => (
            <text
              key={`x-${i}`}
              x={p.x}
              y={chart.height - 4}
              textAnchor="middle"
              fill={i === activeIndex ? '#FFFFFF' : 'rgba(226, 232, 248, 0.72)'}
              fontSize="11"
              fontWeight={i === activeIndex ? '600' : '400'}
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
                height={chart.plotH + 10}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(i)}
              />
            );
          })}
        </svg>
      </div>

      {activePt && (
        <div className="fluid-caption tabular mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2 text-[rgba(226,232,248,0.78)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
              <span>
                {t.chartRegistrations}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.registrations}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>
                {t.chartLogins}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.logins}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              <span>
                {t.chartFailed}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.failed}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#F43F5E]" />
              <span>
                {t.chartBreaches}{' '}
                <strong dir="ltr" className="inline-block font-semibold text-white">
                  {activePt.datum.breaches}
                </strong>
              </span>
            </span>
          </div>
          <span className="font-medium text-white">{displayLabel(activePt.datum.label)}</span>
        </div>
      )}
    </div>
  );
}
