import type { ApiEnvelope, AuthSession } from './types';

const API_BASE = '/api/v1';

let accessToken: string | null = null;
let refreshPromise: Promise<AuthSession | null> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export type QueryValue = string | number | boolean | undefined | null | Array<string | number>;

export function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, String(item));
    } else {
      params.append(key, String(value));
    }
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  allowRefresh?: boolean;
}

async function parseEnvelope<T, M>(response: Response): Promise<ApiEnvelope<T, M>> {
  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const err = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
    throw new ApiError(response.status, err?.code ?? 'REQUEST_FAILED', err?.message ?? `Request failed (${response.status})`, err?.details);
  }
  return payload as ApiEnvelope<T, M>;
}

async function rawRequest<T, M>(path: string, options: RequestOptions): Promise<ApiEnvelope<T, M>> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(`${API_BASE}${path}${buildQuery(options.query)}`, {
    method: options.method ?? 'GET',
    headers,
    body,
    credentials: 'include',
  });
  return parseEnvelope<T, M>(response);
}

/** Rotates the refresh cookie. Single-flight so parallel 401s do not revoke each other's session. */
export function refreshSession(): Promise<AuthSession | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const csrf = getCookie('lx_csrf');
        if (!csrf) {
          accessToken = null;
          return null;
        }
        const headers: Record<string, string> = { Accept: 'application/json', 'x-csrf-token': csrf };
        const response = await fetch(`${API_BASE}/auth/refresh`, { method: 'POST', headers, credentials: 'include' });
        if (!response.ok) {
          accessToken = null;
          return null;
        }
        const payload = (await response.json()) as ApiEnvelope<AuthSession>;
        accessToken = payload.data.accessToken;
        return payload.data;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export async function request<T, M = undefined>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T, M>> {
  try {
    return await rawRequest<T, M>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && options.allowRefresh !== false && error.code !== 'INVALID_CREDENTIALS') {
      const session = await refreshSession();
      if (session) {
        return rawRequest<T, M>(path, options);
      }
      if (accessToken || error.code === 'SESSION_REVOKED') {
        accessToken = null;
        window.dispatchEvent(new CustomEvent('luxe:session-expired'));
      }
    }
    throw error;
  }
}

export const api = {
  get<T, M = undefined>(path: string, query?: Record<string, QueryValue>, options: Partial<RequestOptions> = {}) {
    return request<T, M>(path, { ...options, method: 'GET', query });
  },
  post<T, M = undefined>(path: string, body?: unknown, options: Partial<RequestOptions> = {}) {
    return request<T, M>(path, { ...options, method: 'POST', body });
  },
  put<T, M = undefined>(path: string, body?: unknown, options: Partial<RequestOptions> = {}) {
    return request<T, M>(path, { ...options, method: 'PUT', body });
  },
  patch<T, M = undefined>(path: string, body?: unknown, options: Partial<RequestOptions> = {}) {
    return request<T, M>(path, { ...options, method: 'PATCH', body });
  },
  delete<T, M = undefined>(path: string, body?: unknown, options: Partial<RequestOptions> = {}) {
    return request<T, M>(path, { ...options, method: 'DELETE', body });
  },
};

export async function logoutRequest(): Promise<void> {
  const csrf = getCookie('lx_csrf');
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (csrf) headers['x-csrf-token'] = csrf;
  try {
    await fetch(`${API_BASE}/auth/logout`, { method: 'POST', headers, credentials: 'include' });
  } finally {
    accessToken = null;
  }
}

export function getCsrfToken(): string | null {
  return getCookie('lx_csrf');
}
