import type { ReactNode } from 'react';
import { LanguageToggle } from '@/i18n';

interface AuthBackdropProps {
  children: ReactNode;
}

export function AuthBackdrop({ children }: AuthBackdropProps) {
  return (
    <div className="relative flex min-h-svh w-full items-center justify-center px-4 py-10">
      <div className="fixed top-5 end-5 z-20">
        <LanguageToggle />
      </div>
      <div className="auth-card-shell">{children}</div>
    </div>
  );
}
