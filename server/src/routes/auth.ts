import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { isTest } from '../config/env.js';
import { ApiError } from '../lib/api-error.js';
import {
  CSRF_COOKIE,
  clearAuthCookies,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  setCsrfCookie,
  verifyPassword,
} from '../lib/auth.js';
import { toPublicUser } from '../lib/user.js';
import { requireAuth } from '../middleware/auth.js';
import { PasswordResetTokenModel } from '../models/password-reset-token.js';
import { UserModel } from '../models/user.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../schemas/auth.js';
import { isDuplicateKeyError } from '../services/invoice.js';
import { createSession, endSession, revokeAllSessions, rotateSession } from '../services/session.js';
import { env } from '../config/env.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { message: 'Too many attempts. Please wait and try again.', code: 'RATE_LIMITED' },
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 8,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: { message: 'Too many reset requests. Please wait and try again.', code: 'RATE_LIMITED' },
});

authRouter.use(authLimiter);

authRouter.get('/csrf', (request, response) => {
  const existing = (request.cookies as Record<string, string | undefined>)[CSRF_COOKIE];
  const token = existing || generateOpaqueToken();
  setCsrfCookie(response, token);
  response.json({ token });
});

authRouter.post('/register', async (request, response) => {
  const input = registerSchema.parse(request.body);
  const exists = await UserModel.exists({ email: input.email });
  if (exists) throw new ApiError(409, 'An account with that email already exists');

  let user;
  try {
    user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      business: {
        name: input.businessName?.trim() || `${input.name}'s studio`,
        email: input.email,
      },
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new ApiError(409, 'An account with that email already exists');
    }
    throw error;
  }

  await createSession(user._id.toString(), request, response);
  response.status(201).json({ user: toPublicUser(user) });
});

authRouter.post('/login', async (request, response) => {
  const input = loginSchema.parse(request.body);
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  if (!user) throw new ApiError(401, 'Email or password is incorrect', 'INVALID_CREDENTIALS');

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) throw new ApiError(401, 'Email or password is incorrect', 'INVALID_CREDENTIALS');

  await createSession(user._id.toString(), request, response);
  response.json({ user: toPublicUser(user) });
});

authRouter.post('/refresh', async (request, response) => {
  const userId = await rotateSession(request, response);
  const user = await UserModel.findById(userId);
  if (!user) {
    clearAuthCookies(response);
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }
  response.json({ user: toPublicUser(user) });
});

authRouter.post('/logout', async (request, response) => {
  await endSession(request, response);
  response.status(204).end();
});

export function isDemoWorkspaceEnabled(): boolean {
  if (process.env.ENABLE_DEMO_WORKSPACE !== undefined) {
    return process.env.ENABLE_DEMO_WORKSPACE === 'true';
  }
  return process.env.NODE_ENV !== 'production';
}

authRouter.post('/workspace', async (request, response) => {
  if (!isDemoWorkspaceEnabled()) {
    response.status(404).json({ message: 'API route not found' });
    return;
  }

  let user = await UserModel.findOne({ email: 'demo@ledgerly.app' });

  if (!user) {
    try {
      user = await UserModel.create({
        name: 'Workspace Owner',
        email: 'demo@ledgerly.app',
        passwordHash: await hashPassword(generateOpaqueToken()),
        business: {
          name: 'My Studio',
          email: 'demo@ledgerly.app',
        },
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      user = await UserModel.findOne({ email: 'demo@ledgerly.app' });
      if (!user) throw error;
    }
  }

  await createSession(user._id.toString(), request, response);
  response.json({ user: toPublicUser(user) });
});

authRouter.get('/me', requireAuth, async (request, response) => {
  const user = await UserModel.findById(request.userId);
  if (!user) throw new ApiError(401, 'Account not found', 'UNAUTHORIZED');
  response.json({ user: toPublicUser(user) });
});

authRouter.post('/forgot-password', resetLimiter, async (request, response) => {
  const input = forgotPasswordSchema.parse(request.body);
  const user = await UserModel.findOne({ email: input.email });

  let resetToken: string | undefined;
  if (user) {
    resetToken = generateOpaqueToken();
    await PasswordResetTokenModel.deleteMany({
      user: user._id,
      usedAt: mongoose.trusted({ $exists: false }),
    });
    await PasswordResetTokenModel.create({
      user: user._id,
      tokenHash: hashToken(resetToken),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
  }

  response.json({
    message: 'If that email is registered, a password reset link has been created.',
    ...(resetToken && env.RESET_TOKEN_IN_RESPONSE ? { resetToken } : {}),
  });
});

authRouter.post('/reset-password', resetLimiter, async (request, response) => {
  const input = resetPasswordSchema.parse(request.body);
  const reset = await PasswordResetTokenModel.findOneAndUpdate(
    {
      tokenHash: hashToken(input.token),
      usedAt: mongoose.trusted({ $exists: false }),
      expiresAt: mongoose.trusted({ $gt: new Date() }),
    },
    { $set: { usedAt: new Date() } },
    { returnDocument: 'after' },
  );

  if (!reset) {
    throw new ApiError(400, 'This reset link is invalid or has expired. Request a new one.');
  }

  const user = await UserModel.findById(reset.user);
  if (!user) throw new ApiError(400, 'This reset link is no longer valid.');

  user.passwordHash = await hashPassword(input.password);
  await user.save();
  await PasswordResetTokenModel.deleteMany({
    user: user._id,
    _id: mongoose.trusted({ $ne: reset._id }),
  });
  await revokeAllSessions(user._id.toString());
  clearAuthCookies(response);

  response.json({ message: 'Password updated. Sign in with your new password.' });
});
