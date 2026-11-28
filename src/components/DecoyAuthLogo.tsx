export function DecoyAuthMark({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.25 20.25 7v10L12 21.75 3.75 17V7L12 2.25Z"
        stroke="#F8FAFC"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 6.5 16.75 9.25v5.5L12 17.5 7.25 14.75v-5.5L12 6.5Z"
        stroke="#F8FAFC"
        strokeOpacity="0.45"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.65" fill="#F8FAFC" />
    </svg>
  );
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="bento-icon-pill">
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
