import { describe, expect, it } from 'vitest';
import { bearer, cookieHeader, loginAs, registerCustomer, request, uniq, app } from '../helpers';
import { prisma } from '../../src/lib/prisma';

describe('authentication & sessions', () => {
  const customer = async () => registerCustomer('auth');

  it('registers a customer, returns a session and sets httpOnly refresh + CSRF cookies', async () => {
    const email = `auth.${uniq()}@example.com`;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ firstName: 'Aye', lastName: 'Chan', email, password: 'Guest@12345', phone: '+959111222333' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user).toMatchObject({ email, firstName: 'Aye', lastName: 'Chan', userType: 'CUSTOMER' });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.user.permissions).toEqual([]);

    const rawCookies: string[] = (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    const refresh = rawCookies.find((c) => c.startsWith('lx_refresh='));
    const csrf = rawCookies.find((c) => c.startsWith('lx_csrf='));
    expect(refresh).toBeDefined();
    expect(refresh).toContain('HttpOnly');
    expect(refresh).toContain('Path=/api/v1/auth');
    expect(csrf).toBeDefined();
    expect(csrf).not.toContain('HttpOnly');
  });

  it('rejects duplicate emails and weak passwords with clear errors', async () => {
    const email = `dup.${uniq()}@example.com`;
    const payload = { firstName: 'Dup', lastName: 'User', email, password: 'Guest@12345' };
    expect((await request(app).post('/api/v1/auth/register').send(payload)).status).toBe(200);

    const duplicate = await request(app).post('/api/v1/auth/register').send(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_TAKEN');

    const weak = await request(app)
      .post('/api/v1/auth/register')
      .send({ firstName: 'Weak', lastName: 'Pass', email: `weak.${uniq()}@example.com`, password: 'password' });
    expect(weak.status).toBe(422);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(weak.body.error.details)).toBe(true);
  });

  it('logs in, returns the current user via /me, and rejects bad credentials', async () => {
    const account = await customer();
    const me = await request(app).get('/api/v1/auth/me').set(bearer(account.token));
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(account.email);

    const unauthorized = await request(app).get('/api/v1/auth/me');
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.body.error.code).toBe('UNAUTHENTICATED');

    const badToken = await request(app).get('/api/v1/auth/me').set(bearer('not-a-real-token'));
    expect(badToken.status).toBe(401);

    const wrong = await request(app).post('/api/v1/auth/login').send({ email: account.email, password: 'Wrong@12345' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');

    const unknown = await request(app).post('/api/v1/auth/login').send({ email: `nobody.${uniq()}@example.com`, password: 'Wrong@12345' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('requires the CSRF header for refresh and rotates refresh tokens', async () => {
    const account = await customer();

    const missingCsrf = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieHeader(account));
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe('CSRF_FAILED');

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader(account))
      .set('x-csrf-token', account.csrfToken);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    const rotatedCookies: string[] = (refreshed.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
    const newCookieMap: Record<string, string> = {};
    for (const entry of rotatedCookies) {
      const [pair] = entry.split(';');
      const idx = pair.indexOf('=');
      newCookieMap[pair.slice(0, idx)] = pair.slice(idx + 1);
    }
    expect(newCookieMap.lx_refresh).toBeTruthy();
    expect(newCookieMap.lx_refresh).not.toBe(account.cookies.lx_refresh);

    // Replaying the old (already rotated) refresh token must be rejected and revoke the session family.
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader(account))
      .set('x-csrf-token', account.csrfToken);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REVOKED');

    // The rotated token was revoked as part of reuse detection.
    const newSession = { ...account, cookies: newCookieMap, csrfToken: newCookieMap.lx_csrf };
    const afterReplay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader(newSession))
      .set('x-csrf-token', newSession.csrfToken);
    expect(afterReplay.status).toBe(401);
  });

  it('logs out and invalidates the refresh session', async () => {
    const account = await customer();
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', cookieHeader(account))
      .set('x-csrf-token', account.csrfToken);
    expect(logout.status).toBe(200);

    const refresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieHeader(account))
      .set('x-csrf-token', account.csrfToken);
    expect(refresh.status).toBe(401);
  });

  it('supports the forgot-password / reset-password flow', async () => {
    const account = await customer();
    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({ email: account.email });
    expect(forgot.status).toBe(200);
    const resetUrl = forgot.body.data.devResetUrl as string;
    expect(resetUrl).toContain('/reset-password?token=');

    const token = new URL(resetUrl).searchParams.get('token')!;
    const reset = await request(app).post('/api/v1/auth/reset-password').send({ token, password: 'NewPass@12345' });
    expect(reset.status).toBe(200);

    const reuse = await request(app).post('/api/v1/auth/reset-password').send({ token, password: 'Another@12345' });
    expect(reuse.status).toBe(400);
    expect(reuse.body.error.code).toBe('INVALID_RESET_TOKEN');

    const oldLogin = await request(app).post('/api/v1/auth/login').send({ email: account.email, password: 'Guest@12345' });
    expect(oldLogin.status).toBe(401);
    const login = await loginAs(account.email, 'NewPass@12345');
    expect(login.token).toBeTruthy();
  });

  it('changes password, revokes other sessions, and updates profile', async () => {
    const account = await customer();
    const wrongCurrent = await request(app)
      .post('/api/v1/auth/change-password')
      .set(bearer(account.token))
      .send({ currentPassword: 'Nope@12345', newPassword: 'NewPass@12345' });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    const changed = await request(app)
      .post('/api/v1/auth/change-password')
      .set(bearer(account.token))
      .send({ currentPassword: 'Guest@12345', newPassword: 'NewPass@12345' });
    expect(changed.status).toBe(200);
    const stale = await request(app).get('/api/v1/auth/me').set(bearer(account.token));
    expect(stale.status).toBe(401);
    expect(stale.body.error.code).toBe('SESSION_REVOKED');
    const fresh = await loginAs(account.email, 'NewPass@12345');

    const profile = await request(app)
      .patch('/api/v1/auth/me')
      .set(bearer(fresh.token))
      .send({ firstName: 'Updated', lastName: 'Name', phone: '+959999888777' });
    expect(profile.status).toBe(200);
    expect(profile.body.data).toMatchObject({ firstName: 'Updated', lastName: 'Name', phone: '+959999888777' });
  });

  it('blocks deactivated accounts from logging in and using existing tokens', async () => {
    const account = await customer();
    const userId = account.user.id as string;
    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });

    const login = await request(app).post('/api/v1/auth/login').send({ email: account.email, password: account.password });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('ACCOUNT_DISABLED');

    const me = await request(app).get('/api/v1/auth/me').set(bearer(account.token));
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('ACCOUNT_INACTIVE');

    await prisma.user.update({ where: { id: userId }, data: { isActive: true } });
  });

  it('prevents customers from accessing admin endpoints', async () => {
    const account = await customer();
    const res = await request(app).get('/api/v1/admin/bookings').set(bearer(account.token));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSION');
  });
});
