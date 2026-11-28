import GradientASCII from '@/components/GradientASCII';

export function GlobalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0D0F17]"
    >
      {/* Balanced full-viewport purple-violet-indigo ambient aurora */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute -top-40 left-[4%] h-[58vh] w-[72vw] rounded-full blur-[125px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(147,51,234,0.38) 0%, rgba(124,58,237,0.26) 44%, rgba(99,102,241,0.12) 74%, transparent 90%)',
          }}
        />
        <div
          className="absolute -top-32 right-[4%] h-[50vh] w-[56vw] rounded-full blur-[125px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.26) 0%, rgba(59,130,246,0.16) 55%, transparent 86%)',
          }}
        />
        <div
          className="absolute -bottom-28 left-[16%] h-[46vh] w-[68vw] rounded-full blur-[135px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(109,40,217,0.22) 0%, rgba(79,70,229,0.14) 52%, transparent 86%)',
          }}
        />
      </div>

      {/* Crisp, clearly visible full-viewport GradientASCII matrix */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.54]">
        <GradientASCII
          colors={['#5b21b6', '#7c3aed', '#a855f7', '#60a5fa', '#93c5fd']}
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.82}
          glyphOpacity={0.94}
          gradientOpacity={0.92}
          glow={0.34}
          softness={0.72}
          scale={1.34}
          flicker={0.22}
          flow={0.55}
          speed={0.62}
          grain={0.04}
        />
      </div>

      {/* Light vertical depth gradient (keeps lower half clearly visible) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,15,23,0.04) 0%, rgba(13,15,23,0.18) 52%, rgba(13,15,23,0.46) 100%)',
        }}
      />
    </div>
  );
}
