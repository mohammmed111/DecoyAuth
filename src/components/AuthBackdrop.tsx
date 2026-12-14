import type { ReactNode } from 'react';
import { LanguageToggle } from '@/i18n';

interface AuthBackdropProps {
  children: ReactNode;
  variant?: 'auth' | 'home';
}

export function AuthBackdrop({ children, variant = 'auth' }: AuthBackdropProps) {
  return (
    <div className="auth-viewport-center">
      <div className="lang-toggle-pinned">
        <LanguageToggle />
      </div>
      <div className={variant === 'home' ? 'home-card-shell' : 'auth-card-shell'}>{children}</div>
    </div>
  );
}
