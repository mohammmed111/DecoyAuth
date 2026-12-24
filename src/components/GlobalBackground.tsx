import { useEffect, useRef } from 'react';

const GLYPHS = ' .:=+xX0S8#@';
const CELL_W = 16;
const CELL_H = 26;
const TARGET_FRAME_MS = 1000 / 24;

export function GlobalBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let prefersReduced = motionQuery?.matches ?? false;
    const isAppleGlass = document.documentElement.dataset.glass === 'apple';

    let raf = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let gradient: CanvasGradient | null = null;
    let startTime = performance.now();
    let lastDrawTime = -TARGET_FRAME_MS;

    const renderFrame = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.font =
        '400 13.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (gradient) {
        ctx.fillStyle = gradient;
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
              clamped > 0.55 ? Math.pow((clamped - 0.55) / 0.45, 1.35) * 0.15 : 0;
            ctx.globalAlpha = 0.2 + clamped * 0.24 + crestBoost;
          } else {
            ctx.globalAlpha = 0.22 + clamped * 0.24;
          }
          ctx.fillText(GLYPHS[idx], x, y);
        }
      }
      ctx.globalAlpha = 1;
    };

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

      // Exact Figma Option 02 vertical violet -> indigo -> soft blue gradient
      gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, 'rgba(168, 85, 247, 0.78)');
      gradient.addColorStop(0.45, 'rgba(124, 58, 237, 0.68)');
      gradient.addColorStop(0.78, 'rgba(96, 165, 250, 0.46)');
      gradient.addColorStop(1, 'rgba(13, 15, 23, 0.08)');

      if (prefersReduced) {
        renderFrame(0);
      }
    };

    const tick = (now: number) => {
      if (prefersReduced || document.hidden) {
        raf = 0;
        return;
      }

      if (now - lastDrawTime >= TARGET_FRAME_MS) {
        lastDrawTime = now;
        renderFrame((now - startTime) * 0.001);
      }

      raf = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReduced || document.hidden) {
        renderFrame(0);
        return;
      }
      if (!raf) {
        startTime = performance.now();
        lastDrawTime = -TARGET_FRAME_MS;
        raf = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const onMotionChange = (event: MediaQueryListEvent) => {
      prefersReduced = event.matches;
      if (prefersReduced) {
        stopLoop();
        renderFrame(0);
      } else {
        startLoop();
      }
    };

    resize();
    startLoop();

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery?.addEventListener('change', onMotionChange);

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery?.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="glass-bg-backdrop pointer-events-none fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#0D0F17]"
    >
      {/* Exact Figma Option 02 Ambient Aurora Layers (Deep Violet / Indigo) */}
      <div className="glass-bg-aurora pointer-events-none fixed inset-0 h-screen w-screen">
        {/* Top-left Violet Aurora (#9333EA) */}
        <div
          className="absolute -top-[16vh] left-[4vw] h-[58vh] w-[68vw] rounded-full blur-[155px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(147,51,234,0.34) 0%, rgba(124,58,237,0.20) 48%, transparent 78%)',
          }}
        />

        {/* Top-right Indigo Aurora (#4F46E5) */}
        <div
          className="absolute -top-[13vh] right-[2vw] h-[54vh] w-[58vw] rounded-full blur-[155px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(79,70,229,0.28) 0%, rgba(99,102,241,0.16) 52%, transparent 80%)',
          }}
        />

        {/* Bottom-center Deep Violet Glow (#6D28D9) */}
        <div
          className="absolute -bottom-[14vh] left-[16vw] h-[48vh] w-[68vw] rounded-full blur-[165px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(109,40,217,0.24) 0%, rgba(79,70,229,0.14) 54%, transparent 82%)',
          }}
        />

        {/* Same-hue deep violet/indigo ambient refraction glows — active ONLY under html[data-glass="apple"] */}
        <div
          className="glass-aurora-orb-1 opacity-0 absolute top-[18vh] left-[18vw] h-[44vh] w-[42vw] rounded-full blur-[160px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.30) 0%, rgba(109,40,217,0.16) 50%, transparent 78%)',
          }}
        />
        <div
          className="glass-aurora-orb-2 opacity-0 absolute top-[24vh] right-[16vw] h-[42vh] w-[40vw] rounded-full blur-[165px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(79,70,229,0.28) 0%, rgba(99,102,241,0.14) 52%, transparent 78%)',
          }}
        />
        <div
          className="glass-aurora-orb-3 opacity-0 absolute bottom-[12vh] left-[28vw] h-[38vh] w-[44vw] rounded-full blur-[170px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(147,51,234,0.24) 0%, rgba(91,33,182,0.12) 52%, transparent 80%)',
          }}
        />
      </div>

      {/* Full Edge-to-Edge Animated ASCII Matrix Canvas (Option 02 exact aesthetic) */}
      <canvas
        ref={canvasRef}
        className="glass-bg-canvas pointer-events-none fixed inset-0 block h-screen w-screen"
      />
    </div>
  );
}
