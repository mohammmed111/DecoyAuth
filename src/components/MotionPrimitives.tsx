import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion, type Transition } from 'motion/react';

export const FLUID_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const FLUID_EXIT_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export const ELASTIC_SPRING: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

interface FluidPageProps {
  children: ReactNode;
  className?: string;
}

/**
 * Mode B — Fluid Morph route wrapper (blur + subtle scale + vertical glide).
 * Respects prefers-reduced-motion cleanly via useReducedMotion().
 */
export function FluidPage({ children, className = '' }: FluidPageProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={
        reduced
          ? { opacity: 0 }
          : { opacity: 0, scale: 1.016, y: 14, filter: 'blur(8px)' }
      }
      animate={
        reduced
          ? { opacity: 1 }
          : { opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }
      }
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              scale: 0.974,
              y: -10,
              filter: 'blur(8px)',
              transition: { duration: 0.2, ease: FLUID_EXIT_EASE },
            }
      }
      transition={{ duration: reduced ? 0.14 : 0.38, ease: FLUID_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface FluidItemProps {
  children: ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Staggered child cascade inside FluidPage.
 */
export function FluidItem({ children, delay = 0, className = '' }: FluidItemProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={
        reduced
          ? { opacity: 0 }
          : { opacity: 0, y: 12, scale: 0.985, filter: 'blur(5px)' }
      }
      animate={
        reduced
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      }
      transition={{
        duration: reduced ? 0.12 : 0.44,
        delay: reduced ? 0 : delay,
        ease: FLUID_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Ordered Linear Top Route Progress Bar (2px Violet bar on route navigation).
 */
export function RouteProgressBar({ routeKey }: { routeKey: string }) {
  const reduced = useReducedMotion();

  if (reduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] overflow-hidden"
    >
      <motion.div
        key={routeKey}
        initial={{ scaleX: 0, opacity: 1 }}
        animate={{ scaleX: [0, 1, 1], opacity: [1, 1, 0] }}
        transition={{
          duration: 0.42,
          times: [0, 0.78, 1],
          ease: 'linear',
        }}
        className="h-full w-full origin-left bg-[#C084FC] rtl:origin-right"
      />
    </div>
  );
}

/**
 * Vertical Rolling Odometer Digit Counter (tabular-nums, 0 ghost digits, reduced-motion safe).
 */
export function RollingNumber({
  value,
  className = '',
}: {
  value: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const formatted = value.toLocaleString('en-US');

  if (reduced) {
    return (
      <span dir="ltr" className={`tabular inline-block ${className}`}>
        {formatted}
      </span>
    );
  }

  const chars = [...formatted];

  return (
    <span
      dir="ltr"
      aria-label={formatted}
      className={`tabular inline-flex items-center overflow-hidden leading-[1.16] ${className}`}
    >
      {chars.map((ch, idx) => {
        const digit = Number(ch);
        if (Number.isNaN(digit)) {
          return (
            <span key={`sep-${idx}`} aria-hidden="true" className="inline-block">
              {ch}
            </span>
          );
        }
        const positionFromRight = chars.length - idx;
        return (
          <span
            key={`col-${positionFromRight}`}
            aria-hidden="true"
            className="relative inline-block h-[1.16em] overflow-hidden align-top"
          >
            <motion.span
              initial={{ y: '0em' }}
              animate={{ y: `-${digit * 1.16}em` }}
              transition={{
                duration: 0.56,
                delay: idx * 0.04,
                ease: FLUID_EASE,
              }}
              className="flex flex-col"
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                <span
                  key={n}
                  className="flex h-[1.16em] shrink-0 items-center justify-center leading-[1.16]"
                >
                  {n}
                </span>
              ))}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Directional EN <-> AR blur-crossfade wrapper that preserves route state & form inputs.
 */
export function LanguageTransitionShell({
  lang,
  children,
}: {
  lang: 'en' | 'ar';
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const prevLangRef = useRef(lang);
  const [phase, setPhase] = useState<'idle' | 'in'>('idle');
  const [dirSign, setDirSign] = useState<1 | -1>(1);

  useEffect(() => {
    if (prevLangRef.current === lang) return;
    const nextSign: 1 | -1 = lang === 'ar' ? 1 : -1;
    prevLangRef.current = lang;
    if (reduced) return;

    const rafId = requestAnimationFrame(() => {
      setDirSign(nextSign);
      setPhase('in');
    });
    const timer = window.setTimeout(() => setPhase('idle'), 280);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [lang, reduced]);

  return (
    <motion.div
      animate={
        phase === 'in' && !reduced
          ? { opacity: [0.22, 1], filter: ['blur(6px)', 'blur(0px)'], x: [dirSign * 12, 0] }
          : { opacity: 1, filter: 'blur(0px)', x: 0 }
      }
      transition={{ duration: 0.24, ease: FLUID_EASE }}
      className="relative z-10 min-h-[100dvh] w-full"
    >
      {children}
    </motion.div>
  );
}
