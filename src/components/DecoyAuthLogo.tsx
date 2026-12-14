export function SiteLogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`object-contain select-none drop-shadow-[0_0_12px_rgba(147,51,234,0.45)] ${className}`}
    />
  );
}

export function DecoyAuthMark({ className = 'h-7 w-7' }: { className?: string }) {
  return <SiteLogoMark className={className} />;
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-white/12 bg-white/[0.04] p-1">
        <SiteLogoMark className="h-full w-full" />
      </span>
      <span
        dir="ltr"
        className="text-[15px] font-semibold tracking-[-0.02em] text-[#F8FAFC]"
      >
        DecoyAuth
      </span>
    </div>
  );
}
