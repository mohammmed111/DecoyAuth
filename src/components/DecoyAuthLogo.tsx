const LOGO_FILTER_STYLE = {
  filter: 'brightness(1.18) contrast(1.1) drop-shadow(0 0 8px rgba(168, 85, 247, 0.55))',
} as const;

export function DecoyAuthMark({
  className = '',
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <picture className="shrink-0">
      <source srcSet="/logo.webp" type="image/webp" />
      <img
        src="/logo.png"
        alt={decorative ? '' : 'DecoyAuth'}
        aria-hidden={decorative || undefined}
        width={160}
        height={160}
        decoding="async"
        draggable={false}
        style={LOGO_FILTER_STYLE}
        className={`block aspect-square w-auto shrink-0 object-contain select-none ${
          className || 'h-[clamp(28px,2.3vw,38px)]'
        }`}
      />
    </picture>
  );
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-[clamp(0.5rem,0.7vw,0.75rem)] ${className}`}
    >
      <DecoyAuthMark decorative className="h-[clamp(28px,2.3vw,38px)]" />
      <span
        dir="ltr"
        className="fluid-section-title font-semibold tracking-[-0.02em] text-white"
      >
        DecoyAuth
      </span>
    </div>
  );
}
