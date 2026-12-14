const LOGO_FILTER_STYLE = {
  filter: 'brightness(1.18) contrast(1.1) drop-shadow(0 0 8px rgba(168, 85, 247, 0.55))',
} as const;

export function DecoyAuthMark({ className = '' }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt="DecoyAuth"
      draggable={false}
      style={LOGO_FILTER_STYLE}
      className={`block w-auto shrink-0 object-contain select-none ${
        className || 'h-[clamp(28px,2.3vw,38px)]'
      }`}
    />
  );
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-[clamp(0.5rem,0.7vw,0.75rem)] ${className}`}
    >
      <img
        src="/logo.png"
        alt="DecoyAuth"
        draggable={false}
        style={LOGO_FILTER_STYLE}
        className="block h-[clamp(28px,2.3vw,38px)] w-auto shrink-0 object-contain select-none"
      />
      <span
        dir="ltr"
        className="fluid-section-title font-semibold tracking-[-0.02em] text-white"
      >
        DecoyAuth
      </span>
    </div>
  );
}
