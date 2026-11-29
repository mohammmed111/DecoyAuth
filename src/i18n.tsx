import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Language = 'en' | 'ar';

const LANG_STORAGE_KEY = 'decoyauth_lang';

const translations = {
  en: {
    brand: 'DecoyAuth',
    securityConsole: 'Security Console',
    // Auth common
    username: 'Username',
    usernamePlaceholder: 'Username',
    email: 'Email',
    emailPlaceholder: 'you@decoyauth.edu',
    password: 'Password',
    passwordPlaceholder: 'Password',
    createPasswordPlaceholder: 'Create a password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    adminConsole: 'Admin Console',
    // Login
    signInTitle: 'Sign in',
    signInSubtitle: 'Authenticate to access your protected workspace.',
    signInButton: 'Sign in',
    signingIn: 'Signing in...',
    createAnAccount: 'Create an account',
    accountCreatedPrefix: 'Account',
    accountCreatedSuffix: 'created. Sign in to continue.',
    enterCredentialsError: 'Please enter your username and password.',
    invalidCredentials: 'Invalid credentials',
    honeycheckerSilentNote: 'Verified silently against Honeychecker oracle.',
    usernameRequired: 'Username is required.',
    passwordRequired: 'Password is required.',
    emailInvalid: 'Enter a valid email address.',
    // Bento Split Panel (Auth showcase)
    splitLoginTitle: 'Adaptive honeyword defense',
    splitLoginBody:
      'Every credential is protected by 19 neural decoys and an isolated Honeychecker oracle.',
    splitRegisterTitle: 'Neural decoy enrollment',
    splitRegisterBody:
      '19 realistic honeywords are generated around your password while the true index stays isolated.',
    splitAdminTitle: 'Security operations console',
    splitAdminBody:
      'Inspect live Honeychecker intrusion alerts, audit logs, and automated account containment.',
    tileEngineValue: 'LSTM / RNN',
    tileEngineLabel: 'Neural decoy engine',
    tileSweetwordsValue: '20 Sweetwords',
    tileSweetwordsLabel: 'Per protected account',
    tileAdminLiveValue: 'Real-time',
    tileAdminLiveLabel: 'Breach detection',
    tileAdminOracleValue: 'Isolated DB',
    tileAdminOracleLabel: 'Honeychecker oracle',
    // Register
    createAccountTitle: 'Create account',
    createAccountSubtitle: 'Register with automated honeyword protection.',
    generationModel: 'Generation model',
    lstmRecommended: 'LSTM — Recommended',
    rnnBaseline: 'RNN — Baseline',
    lstmShort: 'LSTM',
    rnnShort: 'RNN',
    createAccountButton: 'Create account',
    creatingAccount: 'Creating account...',
    alreadyHaveAccount: 'Already have an account?',
    passwordMinLength: 'Password must be at least 4 characters long.',
    registrationFailed: 'Unable to complete registration. Please try again.',
    // Admin Login
    consoleSignInTitle: 'Console sign in',
    consoleSignInSubtitle: 'Administrator access for monitoring and breach response.',
    continueToConsole: 'Continue to Console',
    userSignInLink: 'User sign in',
    invalidAdminCredentials: 'Invalid administrator credentials',
    // Home
    verifyingSession: 'Verifying session...',
    welcomePrefix: 'Welcome,',
    homeSubtitle: 'Your account passed Honeychecker verification.',
    sweetwordsUnit: 'sweetwords',
    statusLabel: 'Status',
    activeStatus: 'Active',
    signOut: 'Sign out',
    // Dashboard topbar
    honeycheckerActive: 'Honeychecker Active',
    refreshTelemetry: 'Refresh telemetry',
    userLogin: 'User Login',
    logout: 'Logout',
    failedToLoadTelemetry: 'Failed to load telemetry',
    // Dashboard bento cards
    securityAnalyticsLabel: 'Security Analytics',
    authBreachHeading: 'Authentication & Breach Activity',
    totalAttempts: 'Total Attempts',
    honeywordBreachesSuffix: 'honeyword breaches',
    honeycheckerLiveLabel: 'Honeychecker Live',
    instantAlertsHeading: 'Instant Intrusion Alerts',
    honeywordBreachTitle: 'Honeyword Breach',
    systemNominalTitle: 'System Nominal',
    noBreachesFallback: 'No honeyword triggers detected. Honeychecker oracle standing by.',
    systemMetricsLabel: 'System Metrics',
    engineOverviewHeading: 'Engine & Account Overview',
    kpiRegisteredUsers: 'Registered Users',
    kpiBreachAttempts: 'Breach Attempts',
    kpiBannedAccounts: 'Banned Accounts',
    kpiLstmAccuracy: 'LSTM Test Acc',
    metricLoss: 'Loss',
    metricPerplexity: 'Perplexity',
    metricAcc: 'Acc',
    operationsLabel: 'Operations',
    operationsHeading: 'Users, Audit Log & Bans',
    // Chart legend
    chartAttempts: 'Attempts',
    chartVerified: 'Verified',
    chartBreaches: 'Breaches',
    chartToday: 'Today',
    // Tabs
    tabEvents: 'Events',
    tabUsers: 'Users',
    tabBanned: 'Banned',
    tabSimulator: 'Simulator',
    // Filters
    filterAll: 'All',
    filterBreaches: 'Breaches',
    filterFailed: 'Failed',
    filterSuccess: 'Success',
    filterRegistered: 'Registered',
    searchPlaceholder: 'Search user or IP address...',
    // Table headers
    colTime: 'Time',
    colUser: 'User',
    colIp: 'IP Address',
    colStatus: 'Status',
    colAccount: 'Account',
    colJoined: 'Joined',
    colModel: 'Model',
    colAction: 'Action',
    // Statuses
    statusBreach: 'Honeyword Breach',
    statusFailed: 'Failed Login',
    statusSuccess: 'Sign In',
    statusRegistered: 'Registered',
    statusBlocked: 'Blocked Access',
    statusBannedEvent: 'Account Banned',
    statusUnbannedEvent: 'Ban Lifted',
    statusActive: 'Active',
    statusBanned: 'Banned',
    // Actions & empty states
    actionBan: 'Ban',
    actionUnban: 'Unban',
    ipBlock: 'IP Block',
    noEventsFound: 'No matching audit events found.',
    noUsersYet: 'No registered users yet.',
    noActiveBans: 'No active bans',
    noActiveBansDesc: 'All registered accounts and IP addresses are permitted.',
    // Simulator
    simGenTitle: 'Honeyword Generation Preview',
    simPasswordPlaceholder: 'Enter real password...',
    simGenerate19: 'Generate 19',
    simGenerating: 'Generating...',
    simSugarword: 'Sugarword',
    simHideReal: 'Hide Real',
    simRevealReal: 'Reveal Real',
    simBreachTitle: 'Trigger Honeyword Trap',
    simLiveDefense: 'Live defense test',
    simIpPlaceholder: 'Simulated attacker IP',
    simTriggerBtn: 'Simulate Honeyword Breach',
    simTriggering: 'Running Honeychecker Verification...',
    simAttackerReceives: 'Attacker Receives',
    simHoneycheckerAction: 'Honeychecker Action',
    simAutoBanned: 'Auto-Banned',
    simIndex: 'Index',
    // Relative time
    justNow: 'just now',
    minutesAgo: (n: number) => `${n}m ago`,
    hoursAgo: (n: number) => `${n}h ago`,
    daysAgo: (n: number) => `${n}d ago`,
    breachAlertFormatted: (username: string) =>
      `Breach detected: user "${username}" triggered a honeyword — Auto-Banned`,
  },
  ar: {
    brand: 'DecoyAuth',
    securityConsole: 'لوحة المراقبة الأمنية',
    // Auth common
    username: 'اسم المستخدم',
    usernamePlaceholder: 'أدخل اسم المستخدم',
    email: 'البريد الإلكتروني',
    emailPlaceholder: 'you@decoyauth.edu',
    password: 'كلمة المرور',
    passwordPlaceholder: 'أدخل كلمة المرور',
    createPasswordPlaceholder: 'أنشئ كلمة مرور قوية',
    showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور',
    adminConsole: 'بوابة الإدارة',
    // Login
    signInTitle: 'تسجيل الدخول',
    signInSubtitle: 'أدخل بياناتك للوصول إلى مساحة عملك المحمية.',
    signInButton: 'تسجيل الدخول',
    signingIn: 'جارٍ التحقق...',
    createAnAccount: 'إنشاء حساب',
    accountCreatedPrefix: 'تم إنشاء الحساب',
    accountCreatedSuffix: 'بنجاح. يمكنك تسجيل الدخول الآن.',
    enterCredentialsError: 'يرجى إدخال اسم المستخدم وكلمة المرور.',
    invalidCredentials: 'بيانات الدخول غير صحيحة',
    honeycheckerSilentNote: 'يتم التحقق بصمت عبر وحدة Honeychecker المعزولة.',
    usernameRequired: 'يرجى إدخال اسم المستخدم.',
    passwordRequired: 'يرجى إدخال كلمة المرور.',
    emailInvalid: 'يرجى إدخال بريد إلكتروني صحيح.',
    // Bento Split Panel (Auth showcase)
    splitLoginTitle: 'حماية ذكية بكلمات المرور الوهمية',
    splitLoginBody:
      'كل حساب محمي بـ 19 كلمة مرور مموّهة مولّدة عصبياً ووحدة Honeychecker معزولة.',
    splitRegisterTitle: 'تسجيل محمي بنماذج التوليد العصبية',
    splitRegisterBody:
      'يتم توليد 19 كلمة وهمية واقعية حول كلمة مرورك مع حفظ الفهرس الحقيقي في بيئة معزولة.',
    splitAdminTitle: 'لوحة العمليات الأمنية',
    splitAdminBody:
      'راقب تنبيهات Honeychecker الفورية وسجلات التدقيق وحظر الحسابات المخترقة تلقائياً.',
    tileEngineValue: 'LSTM / RNN',
    tileEngineLabel: 'محرك التمويه العصبي',
    tileSweetwordsValue: '20 Sweetwords',
    tileSweetwordsLabel: 'لكل حساب محمي',
    tileAdminLiveValue: 'فوري',
    tileAdminLiveLabel: 'رصد الاختراقات',
    tileAdminOracleValue: 'قاعدة معزولة',
    tileAdminOracleLabel: 'وحدة Honeychecker',
    // Register
    createAccountTitle: 'إنشاء حساب',
    createAccountSubtitle: 'سجّل حسابك مع حماية تلقائية بكلمات المرور الوهمية.',
    generationModel: 'نموذج التوليد',
    lstmRecommended: 'LSTM الموصى به',
    rnnBaseline: 'RNN الأساسي',
    lstmShort: 'LSTM',
    rnnShort: 'RNN',
    createAccountButton: 'إنشاء حساب',
    creatingAccount: 'جارٍ إنشاء الحساب...',
    alreadyHaveAccount: 'لديك حساب بالفعل؟',
    passwordMinLength: 'يجب أن تتكون كلمة المرور من 4 أحرف على الأقل.',
    registrationFailed: 'تعذر إتمام التسجيل. يرجى المحاولة مجدداً.',
    // Admin Login
    consoleSignInTitle: 'دخول لوحة الإدارة',
    consoleSignInSubtitle: 'صلاحيات المسؤول للمراقبة والاستجابة الفورية للاختراقات.',
    continueToConsole: 'الدخول إلى اللوحة',
    userSignInLink: 'دخول المستخدمين',
    invalidAdminCredentials: 'بيانات المسؤول غير صحيحة',
    // Home
    verifyingSession: 'جارٍ التحقق من الجلسة...',
    welcomePrefix: 'مرحباً،',
    homeSubtitle: 'اجتاز حسابك التحقق بنجاح عبر وحدة Honeychecker المعزولة.',
    sweetwordsUnit: 'كلمة مموّهة',
    statusLabel: 'الحالة',
    activeStatus: 'نشط',
    signOut: 'تسجيل الخروج',
    // Dashboard topbar
    honeycheckerActive: 'المراقبة الفورية نشطة',
    refreshTelemetry: 'تحديث البيانات',
    userLogin: 'دخول المستخدمين',
    logout: 'خروج',
    failedToLoadTelemetry: 'تعذر تحميل بيانات المراقبة',
    // Dashboard bento cards
    securityAnalyticsLabel: 'التحليلات الأمنية',
    authBreachHeading: 'نشاط المصادقة والاختراقات',
    totalAttempts: 'إجمالي المحاولات',
    honeywordBreachesSuffix: 'محاولات اختراق وهمية',
    honeycheckerLiveLabel: 'مراقبة Honeychecker',
    instantAlertsHeading: 'تنبيهات الاختراق الفورية',
    honeywordBreachTitle: 'اختراق بكلمة وهمية',
    systemNominalTitle: 'النظام آمن ومستقر',
    noBreachesFallback: 'لم يتم رصد أي اختراق بكلمات وهمية. وحدة Honeychecker في وضع الاستعداد.',
    systemMetricsLabel: 'مؤشرات النظام',
    engineOverviewHeading: 'ملخص النظام والنماذج',
    kpiRegisteredUsers: 'المستخدمون المسجلون',
    kpiBreachAttempts: 'محاولات الاختراق',
    kpiBannedAccounts: 'الحسابات المحظورة',
    kpiLstmAccuracy: 'دقة اختبار LSTM',
    metricLoss: 'الخسارة',
    metricPerplexity: 'الحيرة',
    metricAcc: 'الدقة',
    operationsLabel: 'العمليات الأمنية',
    operationsHeading: 'إدارة المستخدمين والسجل والحظر',
    // Chart legend
    chartAttempts: 'المحاولات',
    chartVerified: 'دخول ناجح',
    chartBreaches: 'اختراقات',
    chartToday: 'اليوم',
    // Tabs
    tabEvents: 'السجل',
    tabUsers: 'المستخدمون',
    tabBanned: 'المحظورون',
    tabSimulator: 'المحاكي',
    // Filters
    filterAll: 'الكل',
    filterBreaches: 'الاختراقات',
    filterFailed: 'فاشلة',
    filterSuccess: 'ناجحة',
    filterRegistered: 'مسجّل',
    searchPlaceholder: 'ابحث باسم المستخدم أو عنوان IP...',
    // Table headers
    colTime: 'الوقت',
    colUser: 'المستخدم',
    colIp: 'عنوان IP',
    colStatus: 'الحالة',
    colAccount: 'الحساب',
    colJoined: 'تاريخ التسجيل',
    colModel: 'النموذج',
    colAction: 'الإجراء',
    // Statuses
    statusBreach: 'اختراق بكلمة وهمية',
    statusFailed: 'كلمة مرور خاطئة',
    statusSuccess: 'دخول ناجح',
    statusRegistered: 'تسجيل حساب',
    statusBlocked: 'وصول محظور',
    statusBannedEvent: 'تم حظر الحساب',
    statusUnbannedEvent: 'تم إلغاء الحظر',
    statusActive: 'نشط',
    statusBanned: 'محظور',
    // Actions & empty states
    actionBan: 'حظر',
    actionUnban: 'إلغاء الحظر',
    ipBlock: 'حظر IP',
    noEventsFound: 'لا توجد أحداث مطابقة في السجل.',
    noUsersYet: 'لا يوجد مستخدمون مسجلون بعد.',
    noActiveBans: 'لا توجد حالات حظر نشطة',
    noActiveBansDesc: 'جميع الحسابات وعناوين IP مسموح لها بالوصول حالياً.',
    // Simulator
    simGenTitle: 'معاينة توليد الكلمات الوهمية',
    simPasswordPlaceholder: 'أدخل كلمة المرور الحقيقية...',
    simGenerate19: 'توليد 19 كلمة',
    simGenerating: 'جارٍ التوليد...',
    simSugarword: 'الحقيقية',
    simHideReal: 'إخفاء الحقيقية',
    simRevealReal: 'إظهار الحقيقية',
    simBreachTitle: 'محاكاة هجوم بكلمة وهمية',
    simLiveDefense: 'اختبار مباشر للمناقشة',
    simIpPlaceholder: 'عنوان IP افتراضي للمهاجم',
    simTriggerBtn: 'تشغيل محاكاة الاختراق الوهمي',
    simTriggering: 'جارٍ التحقق عبر Honeychecker...',
    simAttackerReceives: 'ما يظهر للمهاجم',
    simHoneycheckerAction: 'استجابة Honeychecker',
    simAutoBanned: 'حظر تلقائي فوري',
    simIndex: 'فهرس',
    // Relative time
    justNow: 'الآن',
    minutesAgo: (n: number) => `منذ ${n} د`,
    hoursAgo: (n: number) => `منذ ${n} س`,
    daysAgo: (n: number) => `منذ ${n} ي`,
    breachAlertFormatted: (username: string) =>
      `تم رصد اختراق: المستخدم "${username}" استخدم كلمة مرور وهمية — تم الحظر تلقائياً`,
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

  return (
    <div
      dir="ltr"
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-lg border border-white/[0.09] bg-[rgba(12,14,22,0.92)] p-0.5 backdrop-blur-[20px] ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`cursor-pointer rounded-[6px] px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
          lang === 'en'
            ? 'bg-white/[0.12] text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('ar')}
        className={`cursor-pointer rounded-[6px] px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
          lang === 'ar'
            ? 'bg-white/[0.12] text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        AR
      </button>
    </div>
  );
}
