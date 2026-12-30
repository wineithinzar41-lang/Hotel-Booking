import { asyncHandler, ok } from '../../lib/http';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { authLimiter } from '../../middleware/rateLimit';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from './auth.schemas';
import * as authService from './auth.service';

export const register = [
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => ok(res, await authService.register(req.body, req, res))),
];

export const login = [
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => ok(res, await authService.login(req.body, req, res))),
];

export const refresh = [asyncHandler(async (req, res) => ok(res, await authService.refreshSession(req, res)))];

export const logout = [asyncHandler(async (req, res) => ok(res, await authService.logout(req, res)))];

export const me = [authenticate, asyncHandler(async (req, res) => ok(res, await authService.getMe(req.auth!.userId)))];

export const forgotPassword = [
  authLimiter,
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await authService.forgotPassword(req.body.email);
    ok(res, {
      message: 'If an account exists for that email, a password reset link has been sent.',
      ...(result.devResetUrl ? { devResetUrl: result.devResetUrl } : {}),
    });
  }),
];

export const resetPassword = [
  authLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => ok(res, await authService.resetPassword(req.body, res))),
];

export const changePassword = [
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req, res) => ok(res, await authService.changePassword(req.auth!.userId, req.body, res))),
];

export const updateProfile = [
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(async (req, res) => ok(res, await authService.updateProfile(req.auth!.userId, req.body))),
];
