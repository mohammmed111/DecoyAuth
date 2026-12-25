import { useId } from 'react';

export function DecoyAuthMark({
  className = '',
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const arcGradId = `decoyauth-d-arc-${uid}`;
  const pillarGradId = `decoyauth-d-pillar-${uid}`;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'DecoyAuth'}
      aria-hidden={decorative || undefined}
      className={`block aspect-square w-auto shrink-0 select-none ${
        className || 'h-[clamp(28px,2.3vw,38px)]'
      }`}
    >
      <defs>
        <linearGradient
          id={arcGradId}
          x1="24"
          y1="20"
          x2="96"
          y2="100"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#E9D5FF" />
          <stop offset="45%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient
          id={pillarGradId}
          x1="28"
          y1="22"
          x2="42"
          y2="98"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
      </defs>
      <rect
        x="6"
        y="6"
        width="108"
        height="108"
        rx="26"
        fill="#131628"
        stroke="#A855F7"
        strokeOpacity="0.45"
        strokeWidth="2.6"
      />
      <rect
        x="30"
        y="28"
        width="13.5"
        height="64"
        rx="6.75"
        fill={`url(#${pillarGradId})`}
      />
      <path
        d="M52 28H64.5C82.6 28 95 41.6 95 60C95 78.4 82.6 92 64.5 92H52V77.5H64C74.4 77.5 80.5 70.1 80.5 60C80.5 49.9 74.4 42.5 64 42.5H52V28Z"
        fill={`url(#${arcGradId})`}
      />
      <circle cx="62" cy="56" r="6.8" fill="#F8FAFC" />
      <path d="M59.2 60.5L57.5 70.5H66.5L64.8 60.5Z" fill="#C084FC" />
    </svg>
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
