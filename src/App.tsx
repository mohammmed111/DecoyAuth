import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { GlobalBackground } from '@/components/GlobalBackground';
import { LanguageProvider } from '@/i18n';
import { AdminLoginPage } from '@/pages/AdminLoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';

export function App() {
  return (
    <LanguageProvider>
      <BrowserRouter>
        <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#0D0F17] text-[#F8FAFC]">
          <GlobalBackground />
          <div className="relative z-10 min-h-[100dvh] w-full">
            <Routes>
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/home" element={<HomePage />} />
              <Route path="/admin-login" element={<AdminLoginPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </div>
        </div>
      </BrowserRouter>
    </LanguageProvider>
  );
}

export default App;
