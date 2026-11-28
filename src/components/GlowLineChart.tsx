import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '@/i18n';
import type { AnalyticsPoint } from '@/lib/api';

interface GlowLineChartProps {
  data: AnalyticsPoint[];
}

export function GlowLineChart({ data }: GlowLineChartProps) {
  const { t } = useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 580, height: 220 });
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(190, Math.round(rect.height));
      setSize(prev => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const chart = useMemo(() => {
    const { width, height } = size;
    const padLeft = 34;
    const padRight = 18;
    const padTop = 20;
    const padBottom = 26;
    const plotW = Math.max(100, width - padLeft - padRight);
    const plotH = Math.max(90, height - padTop - padBottom);

    const safeData =
      data.length > 0
        ? data
        : [
            { date: '', label: 'D-6', attempts: 2, breaches: 0, logins: 2, failed: 0 },
            { date: '', label: 'Today', attempts: 4, breaches: 1, logins: 3, failed: 0 },
          ];

    const maxVal = Math.max(4, ...safeData.map(d => d.attempts));
    const niceMax = Math.ceil(maxVal / 2) * 2;
    const ticks = [0, Math.round(niceMax / 2), niceMax];

    const xAt = (i: number) =>
      safeData.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (safeData.length - 1)) * plotW;

    const yAt = (v: number) => padTop + plotH - (v / niceMax) * plotH;

    const attemptPts = safeData.map((d, i) => ({
      x: xAt(i),
      y: yAt(d.attempts),
      datum: d,
    }));

    const attemptLine = attemptPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const attemptArea = `${attemptLine} L ${attemptPts[attemptPts.length - 1].x.toFixed(1)} ${(
      padTop + plotH
    ).toFixed(1)} L ${attemptPts[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    let defaultActive = Math.max(0, attemptPts.length - 2);
    let bestScore = -1;
    safeData.forEach((d, i) => {
      const score = d.breaches * 4 + d.attempts + i * 0.25;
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
      attemptPts,
      attemptLine,
      attemptArea,
      defaultActive,
    };
  }, [data, size]);

  const activeIndex = hoveredIndex ?? chart.defaultActive;
  const activePt = chart.attemptPts[activeIndex] ?? chart.attemptPts[0];

  const displayLabel = (label: string) => (label === 'Today' ? t.chartToday : label);

  return (
    <div className="relative w-full select-none">
      <div ref={containerRef} dir="ltr" className="bento-chart-height w-full">
        <svg
          width={chart.width}
          height={chart.height}
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          className="h-full w-full overflow-visible"
          role="img"
          aria-label="Authentication attempts and honeyword breaches over time"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            <linearGradient id="amberStroke" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EA580C" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#FB923C" />
            </linearGradient>

            <linearGradient id="amberFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F97316" stopOpacity="0.18" />
              <stop offset="75%" stopColor="#F97316" stopOpacity="0.02" />
              <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
            </linearGradient>

            <filter id="amberGlow" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <filter id="dotGlow" x="-120%" y="-120%" width="340%" height="340%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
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
                  x={chart.padLeft - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#64748B"
                  fontSize="11"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          <path d={chart.attemptArea} fill="url(#amberFill)" />

          <path
            d={chart.attemptLine}
            fill="none"
            stroke="#F97316"
            strokeWidth="3.6"
            strokeOpacity="0.34"
            strokeLinejoin="round"
            strokeLinecap="round"
            filter="url(#amberGlow)"
          />

          <path
            d={chart.attemptLine}
            fill="none"
            stroke="url(#amberStroke)"
            strokeWidth="2.35"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {activePt && (
            <line
              x1={activePt.x}
              y1={chart.padTop}
              x2={activePt.x}
              y2={chart.padTop + chart.plotH}
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}

          {activePt && (
            <g filter="url(#dotGlow)">
              <circle cx={activePt.x} cy={activePt.y} r="9.5" fill="rgba(251, 146, 60, 0.25)" />
              <circle cx={activePt.x} cy={activePt.y} r="5" fill="#FFFFFF" />
              <circle cx={activePt.x} cy={activePt.y} r="2.6" fill="#F97316" />
            </g>
          )}

          {chart.attemptPts.map((p, i) => (
            <text
              key={`x-${i}`}
              x={p.x}
              y={chart.height - 5}
              textAnchor="middle"
              fill={i === activeIndex ? '#E2E8F0' : '#64748B'}
              fontSize="11"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {displayLabel(p.datum.label)}
            </text>
          ))}

          {chart.attemptPts.map((p, i) => {
            const sliceW = chart.plotW / Math.max(1, chart.attemptPts.length);
            return (
              <rect
                key={`hit-${i}`}
                x={p.x - sliceW / 2}
                y={chart.padTop - 6}
                width={sliceW}
                height={chart.plotH + 14}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIndex(i)}
              />
            );
          })}
        </svg>
      </div>

      {activePt && (
        <div className="tabular mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
              <span>
                {t.chartAttempts}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.attempts}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span>
                {t.chartVerified}{' '}
                <strong dir="ltr" className="inline-block font-medium text-slate-100">
                  {activePt.datum.logins}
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
          <span className="text-[11.5px] text-slate-400">{displayLabel(activePt.datum.label)}</span>
        </div>
      )}
    </div>
  );
}
