const rawApiBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000');
const API_BASE = rawApiBase.replace(/\/+$/, '');

const USER_TOKEN_KEY = 'decoyauth_user_token';
const ADMIN_TOKEN_KEY = 'decoyauth_admin_token';

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  model_type: 'LSTM' | 'RNN';
  created_at: string;
  sweetword_count?: number;
}

export interface SecurityEvent {
  id: number;
  timestamp: string;
  username: string;
  ip_address: string;
  event_type:
    | 'LOGIN_SUCCESS'
    | 'FAILED_LOGIN'
    | 'HONEYWORD_BREACH'
    | 'BLOCKED_ACCESS'
    | 'USER_REGISTERED'
    | 'USER_BANNED'
    | 'USER_UNBANNED'
    | string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | string;
  details: string;
}

export interface AnalyticsPoint {
  date: string;
  label: string;
  attempts: number;
  breaches: number;
  logins: number;
  failed: number;
}

export interface ModelEvaluationMetrics {
  test_acc: number;
  test_loss: number;
  perplexity: number;
  best_epoch: number;
}

export interface AdminOverviewResponse {
  kpis: {
    total_attempts: number;
    attempts_change_pct: number;
    registered_users: number;
    breach_attempts: number;
    banned_accounts: number;
    active_bans: number;
    lstm_test_accuracy: number;
    ml_mode: string;
    device?: string;
  };
  model_metrics?: {
    lstm: ModelEvaluationMetrics;
    rnn: ModelEvaluationMetrics;
    device: string;
  };
  analytics: AnalyticsPoint[];
  latest_alert: SecurityEvent | null;
  recent_alerts: SecurityEvent[];
}

export interface ManagedUser {
  id: number;
  username: string;
  email: string;
  model_type: 'LSTM' | 'RNN';
  created_at: string;
  is_banned: boolean;
  sweetword_count: number;
}

export interface BanRecord {
  id: number;
  username: string | null;
  ip_address: string | null;
  reason: string;
  banned_at: string;
  active: boolean;
}

export interface SimulatedSweetword {
  index: number;
  value: string;
  is_sugarword: boolean;
}

export interface SimulateGenerateResponse {
  model_type: 'LSTM' | 'RNN';
  engine_mode: string;
  latency_ms: number;
  sugarword_index: number;
  sweetwords: SimulatedSweetword[];
}

export interface SimulateBreachResponse {
  status: string;
  username: string;
  ip_address: string;
  matched_index: number;
  sugarword_index: number;
  attacker_response: string;
  auto_banned: boolean;
  message: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const tokenStore = {
  getUserToken: () => localStorage.getItem(USER_TOKEN_KEY),
  setUserToken: (token: string) => localStorage.setItem(USER_TOKEN_KEY, token),
  clearUserToken: () => localStorage.removeItem(USER_TOKEN_KEY),
  getAdminToken: () => localStorage.getItem(ADMIN_TOKEN_KEY),
  setAdminToken: (token: string) => localStorage.setItem(ADMIN_TOKEN_KEY, token),
  clearAdminToken: () => localStorage.removeItem(ADMIN_TOKEN_KEY),
};

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Unable to reach DecoyAuth backend API (port 8000).', 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail[0]?.msg || 'Request validation failed'
          : 'Request failed';
    throw new ApiError(detail, response.status);
  }

  return data as T;
}

// Public / User Auth APIs
export function registerUser(payload: {
  username: string;
  email: string;
  password: string;
  model_type: 'LSTM' | 'RNN';
}) {
  return request<{ message: string; user: AuthUser }>('/api/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: { username: string; password: string }) {
  return request<{ token: string; user: AuthUser }>('/api/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser() {
  return request<{ user: AuthUser }>('/api/me', { method: 'GET' }, tokenStore.getUserToken());
}

// Admin Portal APIs
export function adminLogin(payload: { username: string; password: string }) {
  return request<{ token: string; admin: { username: string; role: string } }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminOverview() {
  return request<AdminOverviewResponse>(
    '/api/admin/overview',
    { method: 'GET' },
    tokenStore.getAdminToken()
  );
}

export function fetchAdminEvents(params: { event_type?: string; search?: string; limit?: number }) {
  const qs = new URLSearchParams();
  if (params.event_type && params.event_type !== 'All') qs.set('event_type', params.event_type);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.limit) qs.set('limit', String(params.limit));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return request<{ events: SecurityEvent[] }>(
    `/api/admin/events${query}`,
    { method: 'GET' },
    tokenStore.getAdminToken()
  );
}

export function fetchAdminUsers() {
  return request<{ users: ManagedUser[] }>(
    '/api/admin/users',
    { method: 'GET' },
    tokenStore.getAdminToken()
  );
}

export function banUser(userId: number, reason?: string) {
  return request<{ message: string }>(
    `/api/admin/users/${userId}/ban`,
    {
      method: 'POST',
      body: JSON.stringify({
        reason: reason || 'Manually banned by security administrator',
      }),
    },
    tokenStore.getAdminToken()
  );
}

export function unbanUser(userId: number) {
  return request<{ message: string }>(
    `/api/admin/users/${userId}/unban`,
    { method: 'POST' },
    tokenStore.getAdminToken()
  );
}

export function fetchAdminBans() {
  return request<{ bans: BanRecord[] }>(
    '/api/admin/bans',
    { method: 'GET' },
    tokenStore.getAdminToken()
  );
}

export function unbanRecord(banId: number) {
  return request<{ message: string }>(
    `/api/admin/bans/${banId}/unban`,
    { method: 'POST' },
    tokenStore.getAdminToken()
  );
}

export function simulateGenerate(payload: { password: string; model_type: 'LSTM' | 'RNN' }) {
  return request<SimulateGenerateResponse>(
    '/api/admin/simulate/generate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    tokenStore.getAdminToken()
  );
}

export function simulateBreach(payload: { username: string; ip_address: string }) {
  return request<SimulateBreachResponse>(
    '/api/admin/simulate/breach',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    tokenStore.getAdminToken()
  );
}
