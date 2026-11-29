import GradientASCII from '@/components/GradientASCII';

export function GlobalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0D0F17]"
    >
      {/* Balanced full-viewport purple-violet-indigo ambient aurora (clearer, richer colors) */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute -top-40 left-[4%] h-[58vh] w-[72vw] rounded-full blur-[120px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(168,85,247,0.48) 0%, rgba(124,58,237,0.34) 44%, rgba(99,102,241,0.18) 74%, transparent 90%)',
          }}
        />
        <div
          className="absolute -top-32 right-[4%] h-[50vh] w-[56vw] rounded-full blur-[120px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(139,92,246,0.36) 0%, rgba(59,130,246,0.24) 55%, transparent 86%)',
          }}
        />
        <div
          className="absolute -bottom-28 left-[16%] h-[46vh] w-[68vw] rounded-full blur-[130px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.32) 0%, rgba(79,70,229,0.22) 52%, transparent 86%)',
          }}
        />
      </div>

      {/* Crisp, clearly visible full-viewport GradientASCII matrix */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.76]">
        <GradientASCII
          colors={['#6d28d9', '#8b5cf6', '#c084fc', '#60a5fa', '#93c5fd']}
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.85}
          glyphOpacity={0.98}
          gradientOpacity={0.96}
          glow={0.44}
          softness={0.72}
          scale={1.34}
          flicker={0.22}
          flow={0.55}
          speed={0.62}
          grain={0.04}
        />
      </div>

      {/* Light vertical depth gradient (keeps vivid colors and lower half clearly visible) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,15,23,0.02) 0%, rgba(13,15,23,0.12) 52%, rgba(13,15,23,0.34) 100%)',
        }}
      />
    </div>
  );
}
