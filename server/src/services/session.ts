import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ApiError } from '../lib/api-error.js';
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  hashToken,
  refreshExpiryDate,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../lib/auth.js';
import { RefreshTokenModel } from '../models/refresh-token.js';

function requestMeta(request: Request) {
  return {
    userAgent: (request.get('user-agent') ?? '').slice(0, 300),
    ip: (request.ip ?? request.socket.remoteAddress ?? '').slice(0, 80),
  };
}

export async function createSession(
  userId: string,
  request: Request,
  response: Response,
): Promise<void> {
  const { token: refreshToken, jti } = signRefreshToken(userId);
  await RefreshTokenModel.create({
    user: userId,
    jti,
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiryDate(),
    ...requestMeta(request),
  });

  setAuthCookies(response, signAccessToken(userId), refreshToken);
}

export async function rotateSession(request: Request, response: Response): Promise<string> {
  const rawToken = (request.cookies as Record<string, string | undefined>)[REFRESH_COOKIE];
  if (!rawToken) {
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    clearAuthCookies(response);
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }

  const existing = await RefreshTokenModel.findOne({
    jti: payload.jti,
    user: payload.sub,
  });

  if (!existing) {
    await revokeAllSessions(payload.sub);
    clearAuthCookies(response);
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }

  if (existing.revokedAt) {
    // Reuse of a rotated refresh token: revoke every session for this user.
    await revokeAllSessions(payload.sub);
    clearAuthCookies(response);
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }

  if (existing.expiresAt.getTime() <= Date.now() || hashToken(rawToken) !== existing.tokenHash) {
    await RefreshTokenModel.updateOne({ _id: existing._id }, { $set: { revokedAt: new Date() } });
    clearAuthCookies(response);
    throw new ApiError(401, 'Your session has ended. Sign in again.', 'UNAUTHORIZED');
  }

  const next = signRefreshToken(payload.sub);
  await RefreshTokenModel.create({
    user: payload.sub,
    jti: next.jti,
    tokenHash: hashToken(next.token),
    expiresAt: refreshExpiryDate(),
    ...requestMeta(request),
  });
  await RefreshTokenModel.updateOne(
    { _id: existing._id },
    { $set: { revokedAt: new Date(), replacedByJti: next.jti } },
  );

  setAuthCookies(response, signAccessToken(payload.sub), next.token);
  return payload.sub;
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await RefreshTokenModel.updateMany(
    { user: userId, revokedAt: mongoose.trusted({ $exists: false }) },
    { $set: { revokedAt: new Date() } },
  );
}

export async function endSession(request: Request, response: Response): Promise<void> {
  const rawToken = (request.cookies as Record<string, string | undefined>)[REFRESH_COOKIE];
  let userId = request.userId;

  if (!userId && rawToken) {
    try {
      userId = verifyRefreshToken(rawToken).sub;
    } catch {
      // The cookie will still be cleared below.
    }
  }

  if (userId) {
    await revokeAllSessions(userId);
  }

  clearAuthCookies(response);
}
