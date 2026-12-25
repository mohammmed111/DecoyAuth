import { createContext, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { ELASTIC_SPRING } from '@/components/MotionPrimitives';

export type Language = 'en' | 'ar';

const LANG_STORAGE_KEY = 'portal_lang';
const LEGACY_LANG_STORAGE_KEY = 'decoyauth_lang';

const translations = {
  en: {
    brand: 'DecoyAuth',
    securityConsole: 'Security Console',
    // Neutral User Auth Portal (Strict Stealth Mode — zero security-trap wording)
    portalName: 'Account Portal',
    username: 'Username',
    usernamePlaceholder: 'Enter your username',
    password: 'Password',
    passwordPlaceholder: 'Enter your password',
    createPasswordPlaceholder: 'Create a password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    adminPortalLink: 'Admin Portal',
    // Login
    signInTitle: 'Sign In',
    signInSubtitle: 'Enter your credentials to access your account.',
    signInButton: 'Sign In',
    signingIn: 'Signing in...',
    createAnAccount: 'Create Account',
    accountCreatedPrefix: 'Account',
    accountCreatedSuffix: 'created. Sign in to continue.',
    invalidCredentials: 'Invalid username or password',
    serverUnreachable: 'Unable to reach authentication server. Please try again.',
    usernameRequired: 'Username is required.',
    usernameMinLength: 'Username must be at least 2 characters.',
    passwordRequired: 'Password is required.',
    // Register
    createAccountTitle: 'Create Account',
    createAccountSubtitle: 'Register with a username and password to get started.',
    createAccountButton: 'Create Account',
    creatingAccount: 'Creating account...',
    alreadyHaveAccount: 'Already have an account?',
    passwordMinLength: 'Password must be at least 4 characters long.',
    registrationFailed: 'Unable to complete registration. Please try again.',
    usernameTaken: 'Username is already taken.',
    // Home (Neutral user portal)
    verifyingSession: 'Loading account...',
    welcomePrefix: 'Welcome,',
    homeSubtitle: 'You are signed in to your account.',
    memberSince: 'Member since',
    statusLabel: 'Status',
    activeStatus: 'Active',
    signOut: 'Sign Out',
    // Admin Login (Console only)
    splitAdminTitle: 'Security operations console',
    splitAdminBody:
      'Monitor real-time honeyword breach alerts, review audit logs, and manage account access.',
    tileAdminLiveValue: 'Real-time',
    tileAdminLiveLabel: 'Breach detection',
    tileAdminOracleValue: 'Isolated DB',
    tileAdminOracleLabel: 'Honeychecker store',
    consoleSignInTitle: 'Console Sign In',
    consoleSignInSubtitle: 'Administrator access for monitoring and breach response.',
    continueToConsole: 'Continue to Console',
    userSignInLink: 'User Sign In',
    invalidAdminCredentials: 'Invalid administrator credentials',
    // Dashboard Topbar
    honeycheckerActive: 'Honeychecker Active',
    refreshTelemetry: 'Refresh telemetry',
    userLogin: 'User Portal',
    logout: 'Logout',
    failedToLoadTelemetry: 'Failed to load telemetry',
    // Dashboard 5 Top KPIs
    kpiTotalUsers: 'Total Users',
    kpiRegistrations: 'Registrations',
    kpiSuccessfulLogins: 'Successful Logins',
    kpiDetectedBreaches: 'Detected Breaches',
    kpiBannedAccounts: 'Banned Accounts',
    // Security Activity Chart
    securityAnalyticsLabel: 'Security Activity',
    activityChartHeading: 'Registrations, Logins & Breaches',
    chartRegistrations: 'Registrations',
    chartLogins: 'Logins',
    chartBreaches: 'Breaches',
    chartFailed: 'Failed',
    chartToday: 'Today',
    // Real-Time Breach Alerts Section
    breachAlertsLabel: 'Real-Time Breach Alerts',
    breachAlertsHeading: 'Detected Honeyword Intrusions',
    autoBannedBadge: 'Auto-Banned',
    accountRestoredBadge: 'Unbanned',
    noBreachesTitle: 'No Breaches Detected',
    noBreachesFallback: 'All authentication traffic is nominal. Honeychecker is actively monitoring.',
    // Administrative Tables & Tabs
    operationsLabel: 'Administrative Logs',
    operationsHeading: 'Audit Trails & Account Management',
    tabBreaches: 'Breaches',
    tabLogins: 'Logins',
    tabRegistrations: 'Registrations',
    tabUsersBanned: 'Users & Banned',
    searchPlaceholder: 'Search username, IP, or details...',
    clearSearch: 'Clear search',
    filterAllUsers: 'All',
    filterBannedOnly: 'Banned Only',
    // Table columns
    colTime: 'Timestamp',
    colUser: 'Username',
    colIp: 'IP Address',
    colStatus: 'Status',
    colDetails: 'Details',
    colProtection: 'Protection',
    colJoined: 'Registered',
    colAction: 'Action',
    // Status badges
    statusBreach: 'Breach Detected',
    statusLoginSuccess: 'Login Success',
    statusLoginFailed: 'Login Failed',
    statusRegistered: 'Registered',
    statusAccountBanned: 'Account Banned',
    statusAccountUnbanned: 'Account Unbanned',
    statusActive: 'Active',
    statusBanned: 'Banned',
    protectionInitialized: 'Initialized (10 LSTM)',
    protectionPending: 'Incomplete',
    // Actions & Empty states
    actionBan: 'Ban User',
    actionUnban: 'Unban User',
    actionConfirmBan: 'Confirm Ban?',
    actionConfirmUnban: 'Confirm Unban?',
    actionBannedDone: 'Banned',
    actionUnbannedDone: 'Unbanned',
    loadingTelemetry: 'Loading telemetry...',
    noAnalyticsYet: 'No activity recorded in this period.',
    tabsAriaLabel: 'Administrative log sections',
    noBreachLogs: 'No honeyword breach attempts recorded.',
    noLoginLogs: 'No login attempts recorded.',
    noRegistrationLogs: 'No account registrations recorded.',
    noUsersYet: 'No registered users found.',
    // Relative time
    justNow: 'just now',
    minutesAgo: (n: number) => `${n}m ago`,
    hoursAgo: (n: number) => `${n}h ago`,
    daysAgo: (n: number) => `${n}d ago`,
    breachAlertFormatted: (username: string) =>
      `Honeyword breach detected for user "${username}" — Account automatically banned`,
  },
  ar: {
    brand: 'DecoyAuth',
    securityConsole: 'لوحة المراقبة الأمنية',
    // Neutral User Auth Portal (Strict Stealth Mode — zero security-trap wording)
    portalName: 'بوابة الحسابات',
    username: 'اسم المستخدم',
    usernamePlaceholder: 'أدخل اسم المستخدم',
    password: 'كلمة المرور',
    passwordPlaceholder: 'أدخل كلمة المرور',
    createPasswordPlaceholder: 'أنشئ كلمة مرور',
    showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور',
    adminPortalLink: 'بوابة الإدارة',
    // Login
    signInTitle: 'تسجيل الدخول',
    signInSubtitle: 'أدخل بياناتك للوصول إلى حسابك.',
    signInButton: 'تسجيل الدخول',
    signingIn: 'جارٍ تسجيل الدخول...',
    createAnAccount: 'إنشاء حساب',
    accountCreatedPrefix: 'تم إنشاء الحساب',
    accountCreatedSuffix: 'بنجاح. يمكنك تسجيل الدخول الآن.',
    invalidCredentials: 'اسم المستخدم أو كلمة المرور غير صحيحة',
    serverUnreachable: 'تعذر الاتصال بخادم المصادقة. يرجى المحاولة مجدداً.',
    usernameRequired: 'يرجى إدخال اسم المستخدم.',
    usernameMinLength: 'يجب أن يتكون اسم المستخدم من حرفين على الأقل.',
    passwordRequired: 'يرجى إدخال كلمة المرور.',
    // Register
    createAccountTitle: 'إنشاء حساب',
    createAccountSubtitle: 'أنشئ حساباً جديداً باستخدام اسم مستخدم وكلمة مرور.',
    createAccountButton: 'إنشاء حساب',
    creatingAccount: 'جارٍ إنشاء الحساب...',
    alreadyHaveAccount: 'لديك حساب بالفعل؟',
    passwordMinLength: 'يجب أن تتكون كلمة المرور من 4 أحرف على الأقل.',
    registrationFailed: 'تعذر إتمام التسجيل. يرجى المحاولة مجدداً.',
    usernameTaken: 'اسم المستخدم مستخدم بالفعل.',
    // Home (Neutral user portal)
    verifyingSession: 'جارٍ تحميل الحساب...',
    welcomePrefix: 'مرحباً،',
    homeSubtitle: 'تم تسجيل دخولك إلى حسابك بنجاح.',
    memberSince: 'تاريخ الانضمام',
    statusLabel: 'الحالة',
    activeStatus: 'نشط',
    signOut: 'تسجيل الخروج',
    // Admin Login (Console only)
    splitAdminTitle: 'لوحة العمليات الأمنية',
    splitAdminBody:
      'راقب تنبيهات الاختراق الفورية بكلمات المرور الوهمية وسجلات التدقيق وإدارة الحسابات المحظورة.',
    tileAdminLiveValue: 'فوري',
    tileAdminLiveLabel: 'رصد الاختراقات',
    tileAdminOracleValue: 'قاعدة معزولة',
    tileAdminOracleLabel: 'مخزن Honeychecker',
    consoleSignInTitle: 'دخول لوحة الإدارة',
    consoleSignInSubtitle: 'صلاحيات المسؤول للمراقبة والاستجابة الفورية للاختراقات.',
    continueToConsole: 'الدخول إلى اللوحة',
    userSignInLink: 'بوابة المستخدمين',
    invalidAdminCredentials: 'بيانات المسؤول غير صحيحة',
    // Dashboard Topbar
    honeycheckerActive: 'المراقبة الفورية نشطة',
    refreshTelemetry: 'تحديث البيانات',
    userLogin: 'بوابة المستخدمين',
    logout: 'خروج',
    failedToLoadTelemetry: 'تعذر تحميل بيانات المراقبة',
    // Dashboard 5 Top KPIs
    kpiTotalUsers: 'إجمالي المستخدمين',
    kpiRegistrations: 'التسجيلات',
    kpiSuccessfulLogins: 'الدخول الناجح',
    kpiDetectedBreaches: 'الاختراقات المرصودة',
    kpiBannedAccounts: 'الحسابات المحظورة',
    // Security Activity Chart
    securityAnalyticsLabel: 'النشاط الأمني',
    activityChartHeading: 'التسجيلات وتسجيل الدخول والاختراقات',
    chartRegistrations: 'التسجيلات',
    chartLogins: 'الدخول',
    chartBreaches: 'الاختراقات',
    chartFailed: 'فاشلة',
    chartToday: 'اليوم',
    // Real-Time Breach Alerts Section
    breachAlertsLabel: 'تنبيهات الاختراق الفورية',
    breachAlertsHeading: 'محاولات الاختراق المرصودة',
    autoBannedBadge: 'حظر تلقائي',
    accountRestoredBadge: 'تم فك الحظر',
    noBreachesTitle: 'لا توجد اختراقات مرصودة',
    noBreachesFallback: 'حركة المصادقة مستقرة. وحدة Honeychecker تعمل وتراقب بشكل فوري.',
    // Administrative Tables & Tabs
    operationsLabel: 'السجلات الإدارية',
    operationsHeading: 'سجلات التدقيق وإدارة المستخدمين',
    tabBreaches: 'الاختراقات',
    tabLogins: 'تسجيلات الدخول',
    tabRegistrations: 'التسجيلات',
    tabUsersBanned: 'المستخدمون والمحظورون',
    searchPlaceholder: 'ابحث باسم المستخدم أو IP أو التفاصيل...',
    clearSearch: 'مسح البحث',
    filterAllUsers: 'الكل',
    filterBannedOnly: 'المحظورون فقط',
    // Table columns
    colTime: 'الوقت',
    colUser: 'اسم المستخدم',
    colIp: 'عنوان IP',
    colStatus: 'الحالة',
    colDetails: 'التفاصيل',
    colProtection: 'حالة الحماية',
    colJoined: 'تاريخ التسجيل',
    colAction: 'الإجراء',
    // Status badges
    statusBreach: 'اختراق مرصود',
    statusLoginSuccess: 'دخول ناجح',
    statusLoginFailed: 'دخول فاشل',
    statusRegistered: 'تسجيل حساب',
    statusAccountBanned: 'حظر حساب',
    statusAccountUnbanned: 'إلغاء الحظر',
    statusActive: 'نشط',
    statusBanned: 'محظور',
    protectionInitialized: 'مفعّلة (10 LSTM)',
    protectionPending: 'غير مكتملة',
    // Actions & Empty states
    actionBan: 'حظر المستخدم',
    actionUnban: 'إلغاء الحظر',
    actionConfirmBan: 'تأكيد الحظر؟',
    actionConfirmUnban: 'تأكيد فك الحظر؟',
    actionBannedDone: 'تم الحظر',
    actionUnbannedDone: 'تم فك الحظر',
    loadingTelemetry: 'جارٍ تحميل البيانات...',
    noAnalyticsYet: 'لا يوجد نشاط مسجل خلال هذه الفترة.',
    tabsAriaLabel: 'أقسام السجلات الإدارية',
    noBreachLogs: 'لا توجد محاولات اختراق مسجلة.',
    noLoginLogs: 'لا توجد محاولات تسجيل دخول مسجلة.',
    noRegistrationLogs: 'لا توجد عمليات تسجيل حسابات مسجلة.',
    noUsersYet: 'لا يوجد مستخدمون مسجلون حالياً.',
    // Relative time
    justNow: 'الآن',
    minutesAgo: (n: number) => `منذ ${n} د`,
    hoursAgo: (n: number) => `منذ ${n} س`,
    daysAgo: (n: number) => `منذ ${n} ي`,
    breachAlertFormatted: (username: string) =>
      `تم رصد اختراق بكلمة وهمية للمستخدم "${username}" — تم الحظر تلقائياً`,
  },
} as const;

export type TranslationDict = (typeof translations)[Language];

interface LanguageContextValue {
  lang: Language;
  isRtl: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function readInitialLang(): Language {
  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') return stored;
    const legacy = localStorage.getItem(LEGACY_LANG_STORAGE_KEY);
    if (legacy === 'ar' || legacy === 'en') {
      localStorage.setItem(LANG_STORAGE_KEY, legacy);
      localStorage.removeItem(LEGACY_LANG_STORAGE_KEY);
      return legacy;
    }
  } catch {
    // ignore storage failures
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLang);

  useEffect(() => {
    const dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState(prev => (prev === 'en' ? 'ar' : 'en'));

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isRtl: lang === 'ar',
        setLang,
        toggleLang,
        t: translations[lang],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  const pillId = useId();
  const options: Array<{ code: Language; label: string }> = [
    { code: 'en', label: 'EN' },
    { code: 'ar', label: 'AR' },
  ];

  return (
    <div
      dir="ltr"
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-lg border border-white/[0.13] bg-[#0A0C14] p-0.5 ${className}`}
    >
      {options.map(opt => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            aria-pressed={active}
            onClick={() => setLang(opt.code)}
            className={`relative inline-flex min-h-[30px] min-w-[34px] cursor-pointer items-center justify-center rounded-md px-2.5 py-1 font-mono text-xs font-semibold transition-colors sm:min-h-[28px] ${
              active ? 'text-white' : 'text-[#CBD5E1] hover:text-white'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`lang-pill-${pillId}`}
                transition={ELASTIC_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-md border border-[#C084FC]/50 bg-[#231838]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
