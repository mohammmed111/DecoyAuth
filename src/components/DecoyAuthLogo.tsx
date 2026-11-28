export function DecoyAuthMark({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#F8FAFC"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2L4 5.5V11.5C4 16.8 7.4 21.4 12 22.8C16.6 21.4 20 16.8 20 11.5V5.5L12 2Z" />
    </svg>
  );
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/10 bg-white/[0.05]">
        <DecoyAuthMark />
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
