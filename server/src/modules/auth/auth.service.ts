import type { Request, Response } from 'express';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError, badRequest, conflict, forbidden, unauthorized } from '../../lib/errors';
import { clearAuthCookies, CSRF_COOKIE, CSRF_HEADER, REFRESH_COOKIE, setAuthCookies } from '../../lib/cookies';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  timingSafeEqual,
  verifyPassword,
} from '../../lib/security';
import { sendMail } from '../../lib/mailer';
import { writeAuditLog } from '../../lib/audit';
import { notifyUser } from '../../lib/notifications';
import { serializeUser, userWithAccessInclude } from '../../middleware/auth';
import type { ChangePasswordInput, LoginInput, RegisterInput, ResetPasswordInput, UpdateProfileInput } from './auth.schemas';

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function clientMeta(req: Request) {
  return {
    ip: (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip,
    userAgent: req.headers['user-agent']?.slice(0, 250),
  };
}

async function issueSession(userId: string, tokenVersion: number, req: Request, res: Response): Promise<{ accessToken: string }> {
  const refreshToken = generateOpaqueToken(48);
  const csrfToken = generateOpaqueToken(24);
  const meta = clientMeta(req);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + env.refreshTokenTtlMs),
      createdByIp: meta.ip,
      userAgent: meta.userAgent,
    },
  });
  setAuthCookies(res, refreshToken, csrfToken);
  return { accessToken: signAccessToken(userId, tokenVersion) };
}

export function assertCsrf(req: Request): void {
  const cookieToken = req.cookies?.[CSRF_COOKIE] as string | undefined;
  const headerToken = req.header(CSRF_HEADER);
  if (!cookieToken || !headerToken || !timingSafeEqual(cookieToken, headerToken)) {
    throw new AppError(403, 'CSRF_FAILED', 'Invalid or missing CSRF token');
  }
}

export async function register(input: RegisterInput, req: Request, res: Response) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(input.password),
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone || null,
      userType: 'CUSTOMER',
      lastLoginAt: new Date(),
    },
    include: userWithAccessInclude,
  });

  const session = await issueSession(user.id, user.tokenVersion, req, res);
  void notifyUser({
    userId: user.id,
    type: 'WELCOME',
    title: 'Welcome to LuxeStay',
    message: 'Your account is ready. Discover our rooms and suites and reserve your next escape.',
    link: '/rooms',
  });
  return { user: serializeUser(user), ...session };
}

export async function login(input: LoginInput, req: Request, res: Response) {
  const user = await prisma.user.findUnique({ where: { email: input.email }, include: userWithAccessInclude });
  if (!user) {
    // Perform a dummy verification to keep response timing similar for unknown emails.
    await verifyPassword('$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$0000000000000000000000000000000000000000000', input.password);
    throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  if (user.deletedAt || !user.isActive) {
    throw forbidden('This account has been deactivated. Please contact the hotel.', 'ACCOUNT_DISABLED');
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const session = await issueSession(user.id, user.tokenVersion, req, res);

  if (user.userType === 'STAFF') {
    await writeAuditLog({ actor: user, action: 'auth.login', resourceType: 'User', resourceId: user.id, summary: `${user.email} signed in`, req });
  }
  return { user: serializeUser(user), ...session };
}

export async function refreshSession(req: Request, res: Response) {
  assertCsrf(req);
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) throw unauthorized('No active session', 'NO_SESSION');

  const tokenHash = hashToken(token);
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: { include: userWithAccessInclude } },
  });
  if (!record) {
    clearAuthCookies(res);
    throw unauthorized('Invalid session', 'INVALID_SESSION');
  }

  const reuseDetected = Boolean(record.revokedAt);
  const expired = record.expiresAt.getTime() <= Date.now();
  if (reuseDetected || expired || record.user.deletedAt || !record.user.isActive) {
    if (reuseDetected) {
      // Refresh token reuse: revoke every active session for this user.
      await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    clearAuthCookies(res);
    if (reuseDetected) throw unauthorized('Session has been revoked. Please sign in again.', 'SESSION_REVOKED');
    if (expired) throw unauthorized('Session expired. Please sign in again.', 'SESSION_EXPIRED');
    throw unauthorized('Account is not active', 'ACCOUNT_INACTIVE');
  }

  const newRefreshToken = generateOpaqueToken(48);
  const newCsrfToken = generateOpaqueToken(24);
  const meta = clientMeta(req);

  try {
    await prisma.$transaction(async (tx) => {
      // Atomic compare-and-set prevents two concurrent refreshes from both rotating the same token.
      const revoked = await tx.refreshToken.updateMany({
        where: { id: record.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (revoked.count !== 1) throw unauthorized('Session has been revoked. Please sign in again.', 'SESSION_REVOKED');
      const created = await tx.refreshToken.create({
        data: {
          userId: record.userId,
          tokenHash: hashToken(newRefreshToken),
          expiresAt: new Date(Date.now() + env.refreshTokenTtlMs),
          createdByIp: meta.ip,
          userAgent: meta.userAgent,
        },
      });
      await tx.refreshToken.update({ where: { id: record.id }, data: { replacedByTokenId: created.id } });
    });
  } catch (error) {
    if (error instanceof AppError && error.code === 'SESSION_REVOKED') {
      await prisma.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      clearAuthCookies(res);
    }
    throw error;
  }

  setAuthCookies(res, newRefreshToken, newCsrfToken);
  return { user: serializeUser(record.user), accessToken: signAccessToken(record.userId, record.user.tokenVersion) };
}

export async function logout(req: Request, res: Response) {
  assertCsrf(req);
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (token) {
    await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() } });
  }
  clearAuthCookies(res);
  return { message: 'Signed out' };
}

export async function forgotPassword(email: string): Promise<{ devResetUrl?: string }> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.deletedAt || !user.isActive) return {};

  await prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
  const token = generateOpaqueToken(32);
  await prisma.passwordResetToken.create({
    data: { userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
  });

  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${token}`;
  const mail = await sendMail({
    to: user.email,
    subject: 'Reset your LuxeStay password',
    text: `Hello ${user.firstName},\n\nWe received a request to reset your LuxeStay password. Use the link below within 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<p>Hello ${user.firstName},</p><p>We received a request to reset your LuxeStay password. This link is valid for 30 minutes:</p><p><a href="${resetUrl}">Reset my password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
  });

  // Only available in non-production when no real mail transport is configured (local development convenience).
  if (!env.isProd && !mail.delivered) return { devResetUrl: resetUrl };
  return {};
}

export async function resetPassword(input: ResetPasswordInput, res: Response) {
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash: hashToken(input.token) } });
  if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
    throw badRequest('This password reset link is invalid or has expired', undefined, 'INVALID_RESET_TOKEN');
  }
  const user = await prisma.user.findUnique({ where: { id: record.userId } });
  if (!user || user.deletedAt || !user.isActive) throw badRequest('This account is not active', undefined, 'ACCOUNT_INACTIVE');

  const passwordHash = await hashPassword(input.password);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash, tokenVersion: { increment: 1 } } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  clearAuthCookies(res);
  await writeAuditLog({ actor: user, action: 'auth.password_reset', resourceType: 'User', resourceId: user.id, summary: 'Password reset via email token' });
  return { message: 'Password has been reset. You can now sign in.' };
}

export async function changePassword(userId: string, input: ChangePasswordInput, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw unauthorized();
  const valid = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!valid) throw badRequest('Current password is incorrect', undefined, 'INVALID_CURRENT_PASSWORD');
  if (input.currentPassword === input.newPassword) throw badRequest('New password must be different from the current password', undefined, 'SAME_PASSWORD');

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash, tokenVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  clearAuthCookies(res);
  await writeAuditLog({ actor: user, action: 'auth.password_changed', resourceType: 'User', resourceId: user.id, summary: 'Password changed by account owner' });
  return { message: 'Password updated. Please sign in again.' };
}

export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw unauthorized();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { firstName: input.firstName, lastName: input.lastName, phone: input.phone || null },
    include: userWithAccessInclude,
  });
  return serializeUser(updated);
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: userWithAccessInclude });
  if (!user || user.deletedAt || !user.isActive) throw unauthorized('Account is not active', 'ACCOUNT_INACTIVE');
  return serializeUser(user);
}
