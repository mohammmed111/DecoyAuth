import { useEffect, useRef } from 'react';

const GLYPHS = ' .:=+xX0S8#@';
const CELL_W = 16;
const CELL_H = 26;

export function GlobalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let baseGradient: CanvasGradient | null = null;
    let glassGradient: CanvasGradient | null = null;
    let startTime = performance.now();

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      cols = Math.ceil(width / CELL_W) + 2;
      rows = Math.ceil(height / CELL_H) + 2;

      // Exact midnight violet -> royal purple -> indigo vertical gradient
      baseGradient = ctx.createLinearGradient(0, 0, 0, height);
      baseGradient.addColorStop(0, 'rgba(168, 85, 247, 0.78)');
      baseGradient.addColorStop(0.45, 'rgba(124, 58, 237, 0.68)');
      baseGradient.addColorStop(0.78, 'rgba(99, 102, 241, 0.44)');
      baseGradient.addColorStop(1, 'rgba(11, 13, 20, 0.08)');

      // Richer same-hue royal violet/indigo gradient baked directly into canvas (zero CSS filter seams)
      glassGradient = ctx.createLinearGradient(0, 0, 0, height);
      glassGradient.addColorStop(0, 'rgba(168, 85, 247, 0.92)');
      glassGradient.addColorStop(0.44, 'rgba(124, 58, 237, 0.82)');
      glassGradient.addColorStop(0.78, 'rgba(99, 102, 241, 0.54)');
      glassGradient.addColorStop(1, 'rgba(11, 13, 20, 0.10)');
    };

    const draw = (now: number) => {
      const t = (now - startTime) * 0.001;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.font =
        '400 13.5px "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      const isAppleGlass = document.documentElement.dataset.glass === 'apple';
      const activeGrad = isAppleGlass ? glassGradient : baseGradient;
      if (activeGrad) {
        ctx.fillStyle = activeGrad;
      }

      const maxIdx = GLYPHS.length - 1;
      const offsetX = (width - cols * CELL_W) / 2 + CELL_W / 2;
      const offsetY = (height - rows * CELL_H) / 2 + CELL_H / 2;

      for (let r = 0; r < rows; r++) {
        const y = offsetY + r * CELL_H;
        const rowWave = Math.sin(r * 0.24 - t * 0.85);
        for (let c = 0; c < cols; c++) {
          const x = offsetX + c * CELL_W;
          const wave1 = Math.sin(c * 0.19 + r * 0.14 - t * 1.15);
          const wave2 = Math.cos(c * 0.11 - r * 0.17 + t * 0.75);
          const shimmer = Math.sin((c * 1.7 + r * 2.3) * 0.35 + t * 1.6) * 0.16;
          const intensity = 0.5 + 0.28 * wave1 + 0.18 * wave2 + 0.12 * rowWave + shimmer;
          const clamped = Math.max(0, Math.min(1, intensity));
          const idx = Math.round(clamped * maxIdx);
          if (idx === 0) continue;

          if (isAppleGlass) {
            const crestBoost =
              clamped > 0.55 ? Math.pow((clamped - 0.55) / 0.45, 1.35) * 0.16 : 0;
            ctx.globalAlpha = 0.2 + clamped * 0.24 + crestBoost;
          } else {
            ctx.globalAlpha = 0.22 + clamped * 0.24;
          }
          ctx.fillText(GLYPHS[idx], x, y);
        }
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) {
        startTime = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };

    resize();
    raf = requestAnimationFrame(draw);

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="glass-bg-backdrop pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full overflow-hidden bg-[#0B0D14]"
    >
      {/* Pure multi-stop radial gradients (zero heavy CSS blur/filter tile seams in Chromium) */}
      <div className="glass-bg-aurora pointer-events-none fixed inset-0 h-[100dvh] w-full overflow-hidden">
        {/* Top-left Royal Violet Aurora (#7C3AED / #9333EA) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(62% 52% at 22% 14%, rgba(147,51,234,0.34) 0%, rgba(124,58,237,0.18) 42%, transparent 74%)',
          }}
        />

        {/* Top-right Deep Indigo Aurora (#4F46E5) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(54% 48% at 78% 18%, rgba(79,70,229,0.28) 0%, rgba(99,102,241,0.14) 44%, transparent 74%)',
          }}
        />

        {/* Bottom-center Deep Violet Glow (#6D28D9) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(62% 46% at 50% 92%, rgba(109,40,217,0.26) 0%, rgba(79,70,229,0.12) 45%, transparent 74%)',
          }}
        />

        {/* Slow-drifting same-hue Royal Violet / Indigo ambient glows — active ONLY under html[data-glass="apple"] */}
        <div
          className="glass-aurora-orb-1 pointer-events-none absolute -inset-[10%] opacity-0"
          style={{
            background:
              'radial-gradient(36% 34% at 32% 42%, rgba(124,58,237,0.30) 0%, rgba(109,40,217,0.14) 48%, transparent 74%)',
          }}
        />
        <div
          className="glass-aurora-orb-2 pointer-events-none absolute -inset-[10%] opacity-0"
          style={{
            background:
              'radial-gradient(34% 32% at 68% 36%, rgba(79,70,229,0.26) 0%, rgba(124,58,237,0.14) 48%, transparent 74%)',
          }}
        />
        <div
          className="glass-aurora-orb-3 pointer-events-none absolute -inset-[10%] opacity-0"
          style={{
            background:
              'radial-gradient(38% 34% at 52% 72%, rgba(168,85,247,0.24) 0%, rgba(91,33,182,0.12) 50%, transparent 76%)',
          }}
        />
      </div>

      {/* Full Edge-to-Edge Animated ASCII Matrix Canvas */}
      <canvas
        ref={canvasRef}
        className="glass-bg-canvas pointer-events-none fixed inset-0 block h-[100dvh] w-full"
      />
    </div>
  );
}
