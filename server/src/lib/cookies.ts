import type { Response } from 'express';
import { env } from '../config/env';

export const REFRESH_COOKIE = 'lx_refresh';
export const CSRF_COOKIE = 'lx_csrf';
export const CSRF_HEADER = 'x-csrf-token';

const baseCookie = {
  secure: env.isProd,
  sameSite: env.COOKIE_SAME_SITE,
  ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
};

export function setAuthCookies(res: Response, refreshToken: string, csrfToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie,
    httpOnly: true,
    path: '/api/v1/auth',
    maxAge: env.refreshTokenTtlMs,
  });
  res.cookie(CSRF_COOKIE, csrfToken, {
    ...baseCookie,
    httpOnly: false,
    path: '/',
    maxAge: env.refreshTokenTtlMs,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, httpOnly: true, path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE, { ...baseCookie, httpOnly: false, path: '/' });
}
