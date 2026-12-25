import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/**
 * Unified pixel-aligned SVG icon primitives for DecoyAuth.
 * Standardized on a 24x24 grid, 1.75 stroke weight, round caps/joins,
 * zero external icon fonts/CDNs, and automatic RTL mirroring on directional glyphs.
 */
function baseSvgProps(
  { className = 'h-4 w-4 shrink-0', strokeWidth = 1.75, ...rest }: IconProps,
  directional = false
): SVGProps<SVGSVGElement> {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    className: `${className}${directional ? ' rtl:scale-x-[-1]' : ''}`,
    ...rest,
  };
}

export function IconUser(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </svg>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="9.5" cy="8.5" r="3.5" />
      <path d="M3 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16.5 5.4a3.2 3.2 0 0 1 0 6.2" />
      <path d="M21 20a5.2 5.2 0 0 0-3.2-4.8" />
    </svg>
  );
}

export function IconUserPlus(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="9.5" cy="8.5" r="3.5" />
      <path d="M3 20a6.5 6.5 0 0 1 13 0" />
      <path d="M19 8v6" />
      <path d="M16 11h6" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
      <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5-9.5-6.5-9.5-6.5Z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.6A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.8 16.8 0 0 1-2.85 3.66" />
      <path d="M6.61 6.61A16.8 16.8 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.58 0 3.01-.36 4.28-.96" />
      <path d="M3 3l18 18" />
    </svg>
  );
}

export function IconLogIn(props: IconProps) {
  return (
    <svg {...baseSvgProps(props, true)}>
      <path d="M14 4h4.5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H14" />
      <path d="M10 16.5L14.5 12 10 7.5" />
      <path d="M14.5 12H3.5" />
    </svg>
  );
}

export function IconLogOut(props: IconProps) {
  return (
    <svg {...baseSvgProps(props, true)}>
      <path d="M9.5 4H5.5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
      <path d="M15.5 16.5L20 12l-4.5-4.5" />
      <path d="M20 12H9" />
    </svg>
  );
}

export function IconArrowLeft(props: IconProps) {
  return (
    <svg {...baseSvgProps(props, true)}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M20 11a8 8 0 0 0-14.3-4.6L3.5 8.5" />
      <path d="M3.5 4v4.5H8" />
      <path d="M4 13a8 8 0 0 0 14.3 4.6l2.2-2.1" />
      <path d="M20.5 20v-4.5H16" />
    </svg>
  );
}

export function IconActivity(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M2.5 12h4l2.7-7 4.6 14 2.7-7h5" />
    </svg>
  );
}

export function IconRadar(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <path d="M12 12l5.6-5.6" />
    </svg>
  );
}

export function IconShieldAlert(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M12 3l7.5 3.2v5.4c0 4.8-3.2 8.7-7.5 10.2-4.3-1.5-7.5-5.4-7.5-10.2V6.2L12 3Z" />
      <path d="M12 8.5v4.2" />
      <circle cx="12" cy="16" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconShieldCheck(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M12 3l7.5 3.2v5.4c0 4.8-3.2 8.7-7.5 10.2-4.3-1.5-7.5-5.4-7.5-10.2V6.2L12 3Z" />
      <path d="M9 12.2l2.1 2.1 4-4.2" />
    </svg>
  );
}

export function IconBan(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M4 6h7" />
      <path d="M15 6h5" />
      <circle cx="13" cy="6" r="2" />
      <path d="M4 12h3" />
      <path d="M11 12h9" />
      <circle cx="9" cy="12" r="2" />
      <path d="M4 18h10" />
      <path d="M18 18h2" />
      <circle cx="16" cy="18" r="2" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="10.75" cy="10.75" r="6.75" />
      <path d="M15.55 15.55L20 20" />
    </svg>
  );
}

export function IconAlertCircle(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4.5" />
      <circle cx="12" cy="15.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconCheckCircle(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.8 12.2l2.2 2.2 4.3-4.4" />
    </svg>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M20 6L9.5 16.5 4.5 11.5" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...baseSvgProps(props)}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}
