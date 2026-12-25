import { useEffect, useRef } from 'react';

// Upgraded Original Numbers & Letters Wave Matrix (26fps, DPR<=2, Reduced-Motion Safe)
const GLYPHS = ' .:-=+0a4x7X9S8A#';
const CELL_W = 18;
const CELL_H = 26;
const TARGET_FRAME_MS = 1000 / 26;

interface GlobalBackgroundProps {
  isStealth?: boolean;
}

export function GlobalBackground({ isStealth = false }: GlobalBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stealthRef = useRef(isStealth);

  useEffect(() => {
    stealthRef.current = isStealth;
  }, [isStealth]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let prefersReduced = motionQuery?.matches ?? false;

    let raf = 0;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let cols = 1;
    let rows = 1;
    let gradient: CanvasGradient | null = null;
    let startTime = performance.now();
    let lastDrawTime = -TARGET_FRAME_MS;

    const buildGradient = () => {
      const g = ctx.createLinearGradient(0, 0, 0, Math.max(1, height));
      // Strict 0 · Original Violet high-contrast stops
      g.addColorStop(0, 'rgba(192, 132, 252, 0.92)');
      g.addColorStop(0.45, 'rgba(168, 85, 247, 0.80)');
      g.addColorStop(0.78, 'rgba(124, 58, 237, 0.56)');
      g.addColorStop(1, 'rgba(13, 15, 23, 0.14)');
      gradient = g;
    };

    const renderFrame = (sec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.font =
        '500 13.5px "JetBrains Mono", "Cascadia Code", Consolas, ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (gradient) {
        ctx.fillStyle = gradient;
      }

      const alphaMult = stealthRef.current ? 0.78 : 1.0;
      const maxIdx = GLYPHS.length - 1;
      const offsetX = (width - cols * CELL_W) * 0.5 + CELL_W * 0.5;
      const offsetY = (height - rows * CELL_H) * 0.5 + CELL_H * 0.5;

      for (let r = 0; r < rows; r++) {
        const y = Math.round(offsetY + r * CELL_H);
        const rowWave = Math.sin(r * 0.24 - sec * 0.82);
        for (let c = 0; c < cols; c++) {
          const x = Math.round(offsetX + c * CELL_W);
          const wave1 = Math.sin(c * 0.19 + r * 0.14 - sec * 1.12);
          const wave2 = Math.cos(c * 0.11 - r * 0.17 + sec * 0.72);
          const shimmer = Math.sin((c * 1.7 + r * 2.3) * 0.35 + sec * 1.45) * 0.14;
          const clamped = Math.max(
            0,
            Math.min(1, 0.5 + 0.28 * wave1 + 0.18 * wave2 + 0.12 * rowWave + shimmer)
          );
          const idx = Math.round(clamped * maxIdx);
          if (idx === 0) continue;

          const crest = clamped > 0.6 ? Math.pow((clamped - 0.6) / 0.4, 1.25) * 0.24 : 0;
          ctx.globalAlpha = Math.min(0.76, (0.2 + clamped * 0.3 + crest) * alphaMult);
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

      buildGradient();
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
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#0D0F17]"
    >
      {/* Pure 0 · Original Violet Restrained Ambient Depth */}
      <div
        className="pointer-events-none fixed inset-0 transition-opacity duration-500"
        style={{ opacity: isStealth ? 0.56 : 1 }}
      >
        <div
          className="absolute -top-[18vh] left-[6vw] h-[52vh] w-[62vw] rounded-full blur-[155px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(168,85,247,0.22) 0%, transparent 74%)',
          }}
        />
        <div
          className="absolute -bottom-[16vh] right-[8vw] h-[46vh] w-[56vw] rounded-full blur-[155px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(168,85,247,0.14) 0%, transparent 76%)',
          }}
        />
      </div>

      {/* Upgraded Animated Numbers & Letters Matrix */}
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 block h-screen w-screen" />

      {/* Option 1: Subtle 24px Dot-Grid & SVG Film Grain */}
      <div className="aw-dot-grid" data-stealth={isStealth ? 'true' : 'false'} />
      <div className="aw-film-grain" />
    </div>
  );
}
