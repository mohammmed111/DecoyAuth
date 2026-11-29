import GradientASCII from '@/components/GradientASCII';

export function GlobalBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[#0D0F17]"
    >
      {/* Balanced full-viewport deep violet-indigo ambient aurora (softer top edge) */}
      <div className="pointer-events-none fixed inset-0 h-screen w-screen">
        <div
          className="absolute -top-40 left-[4%] h-[56vh] w-[70vw] rounded-full blur-[125px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(139,92,246,0.34) 0%, rgba(109,40,217,0.24) 45%, rgba(79,70,229,0.12) 74%, transparent 90%)',
          }}
        />
        <div
          className="absolute -top-32 right-[4%] h-[48vh] w-[54vw] rounded-full blur-[125px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.26) 0%, rgba(59,130,246,0.18) 55%, transparent 86%)',
          }}
        />
        <div
          className="absolute -bottom-28 left-[16%] h-[46vh] w-[68vw] rounded-full blur-[130px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(109,40,217,0.28) 0%, rgba(79,70,229,0.20) 52%, transparent 86%)',
          }}
        />
      </div>

      {/* Crisp deep violet-indigo GradientASCII matrix — full 100vw x 100vh edge-to-edge */}
      <div className="pointer-events-none fixed inset-0 h-screen w-screen opacity-[0.68]">
        <GradientASCII
          colors={['#5b21b6', '#7c3aed', '#a855f7', '#60a5fa', '#93c5fd']}
          shape="horizon"
          characters=" =+xX0S8#@"
          cellSize={18}
          density={0.86}
          glyphOpacity={0.95}
          gradientOpacity={0.92}
          glow={0.34}
          softness={0.76}
          scale={1.45}
          flicker={0.28}
          flow={0.72}
          speed={0.85}
          grain={0.04}
          intro={false}
        />
      </div>

      {/* Soft top-edge darkening (~20% softer at very top) + gentle lower depth */}
      <div
        className="pointer-events-none fixed inset-0 h-screen w-screen"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,15,23,0.30) 0%, rgba(13,15,23,0.10) 28%, rgba(13,15,23,0.16) 64%, rgba(13,15,23,0.38) 100%)',
        }}
      />
    </div>
  );
}
