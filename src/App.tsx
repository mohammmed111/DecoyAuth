import { AnimatePresence, MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GlobalBackground } from '@/components/GlobalBackground';
import { LanguageTransitionShell, RouteProgressBar } from '@/components/MotionPrimitives';
import { LanguageProvider, useLanguage } from '@/i18n';
import { AdminLoginPage } from '@/pages/AdminLoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';

const STEALTH_PATHS = new Set(['/', '/login', '/register', '/home']);

function AppRoutes() {
  const location = useLocation();
  const { lang } = useLanguage();
  const isStealth = STEALTH_PATHS.has(location.pathname);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#0D0F17] text-[#F8FAFC]">
      <GlobalBackground isStealth={isStealth} />
      <RouteProgressBar routeKey={location.pathname} />
      <LanguageTransitionShell lang={lang}>
        <AnimatePresence mode="wait" initial={false}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/home" element={<HomePage />} />
            <Route path="/admin-login" element={<AdminLoginPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </AnimatePresence>
      </LanguageTransitionShell>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LanguageProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </LanguageProvider>
    </MotionConfig>
  );
}

export default App;
