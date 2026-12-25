import { useId } from 'react';

export interface DecoyAuthMarkProps {
  className?: string;
  decorative?: boolean;
  /**
   * "tile" renders the complete Echo-D Monogram inside its official rounded dark violet-rimmed tile
   * (matching favicon.svg, logo.png, and og-image.png).
   * "mark" renders the standalone 3-part Echo-D Monogram optically centered with clean padding.
   */
  variant?: 'tile' | 'mark';
}

export function DecoyAuthMark({
  className = '',
  decorative = false,
  variant = 'tile',
}: DecoyAuthMarkProps) {
  const uid = useId().replace(/:/g, '');
  const tileGradId = `echo-d-tile-${uid}`;
  const spineGradId = `echo-d-spine-${uid}`;
  const bowGradId = `echo-d-bow-${uid}`;
  const echoGradId = `echo-d-echo-${uid}`;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'DecoyAuth'}
      aria-hidden={decorative || undefined}
      className={`block aspect-square w-auto shrink-0 select-none ${className || 'h-[30px]'}`}
    >
      <defs>
        {variant === 'tile' && (
          <linearGradient
            id={tileGradId}
            x1="1"
            y1="1"
            x2="31"
            y2="31"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#121523" />
            <stop offset="100%" stopColor="#0B0D17" />
          </linearGradient>
        )}
        <linearGradient
          id={spineGradId}
          x1="2"
          y1="4"
          x2="8"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#E9D5FF" />
        </linearGradient>
        <linearGradient
          id={bowGradId}
          x1="10"
          y1="4"
          x2="21"
          y2="28"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient
          id={echoGradId}
          x1="21"
          y1="6"
          x2="28"
          y2="26"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
      </defs>

      {variant === 'tile' && (
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="7.5"
          fill={`url(#${tileGradId})`}
          stroke="#A855F7"
          strokeOpacity="0.44"
          strokeWidth="1"
        />
      )}

      <g transform={variant === 'tile' ? 'translate(4.3 4) scale(0.75)' : 'translate(0.35 0)'}>
        {/* 1. Left crisp white-to-lavender vertical split spine */}
        <path
          d="M2 5.5C2 4.67 2.67 4 3.5 4H7.2V28H3.5C2.67 28 2 27.33 2 26.5V5.5Z"
          fill={`url(#${spineGradId})`}
        />
        {/* 2. Middle vibrant-violet D arc cleanly separated from the spine */}
        <path
          d="M9.5 4.5H13.2C17.8 4.5 20.6 9.1 20.6 16C20.6 22.9 17.8 27.5 13.2 27.5H9.5V22.5H12.9C15.2 22.5 16.2 19.8 16.2 16C16.2 12.2 15.2 9.5 12.9 9.5H9.5V4.5Z"
          fill={`url(#${bowGradId})`}
        />
        {/* 3. Outer receding deeper-violet concentric decoy crescent */}
        <path
          d="M21.5 6.5C25.2 9.2 27.2 12.4 27.2 16C27.2 19.6 25.2 22.8 21.5 25.5"
          stroke={`url(#${echoGradId})`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function DecoyAuthBrand({ className = '' }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-[clamp(0.5rem,0.7vw,0.75rem)] ${className}`}
    >
      <DecoyAuthMark variant="tile" decorative className="h-[30px]" />
      <span
        dir="ltr"
        className="fluid-section-title font-semibold tracking-[-0.02em] text-white"
      >
        DecoyAuth
      </span>
    </div>
  );
}
