const rawApiBase =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  (import.meta.env.VITE_API_URL as string | undefined) ??
  (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000');
const API_BASE = rawApiBase.replace(/\/+$/, '');

const USER_TOKEN_KEY = 'decoyauth_user_token';
const ADMIN_TOKEN_KEY = 'decoyauth_admin_token';

export interface AuthUser {
  id: string;
  username: string;
  created_at: string;
}

export interface SecurityEvent {
  id: number;
  user_id: string | null;
  username: string;
  event_type:
    | 'REGISTER'
    | 'LOGIN_SUCCESS'
    | 'LOGIN_FAILED'
    | 'BREACH_DETECTED'
    | 'ACCOUNT_BANNED'
    | 'ACCOUNT_UNBANNED'
    | string;
  ip_address: string;
  user_agent: string;
  details: string;
  created_at: string;
}

export interface BreachAlert extends SecurityEvent {
  auto_banned: boolean;
  account_is_banned: boolean;
}

export interface AnalyticsPoint {
  date: string;
  label: string;
  registrations: number;
  logins: number;
  failed: number;
  breaches: number;
  total: number;
}

export interface AdminOverviewResponse {
  kpis: {
    total_users: number;
    total_registrations: number;
    successful_logins: number;
    failed_logins: number;
    detected_breaches: number;
    banned_accounts: number;
  };
  system: {
    auth_db: string;
    honeychecker_db: string;
    model: string;
    mode: string;
  };
  analytics: AnalyticsPoint[];
  breach_alerts: BreachAlert[];
}

export interface ManagedUser {
  id: string;
  username: string;
  is_banned: boolean;
  created_at: string;
  sweetword_count: number;
  protection_initialized: boolean;
  breach_count: number;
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
    throw new ApiError('Unable to reach authentication server. Please try again.', 0);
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

// Public / User Auth APIs (Stealth payloads only)
export function registerUser(payload: { username: string; password: string }) {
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

export function banUser(userId: string, reason?: string) {
  return request<{ message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/ban`,
    {
      method: 'POST',
      body: JSON.stringify({
        reason: reason || 'Manually banned by security administrator',
      }),
    },
    tokenStore.getAdminToken()
  );
}

export function unbanUser(userId: string) {
  return request<{ message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/unban`,
    { method: 'POST' },
    tokenStore.getAdminToken()
  );
}
