import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { CookieOptions, Response } from 'express';
import { allowedOrigins, env, isProduction, isTest } from '../config/env.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
export const ACCESS_COOKIE = 'ledgerly_access';
export const REFRESH_COOKIE = 'ledgerly_refresh';
export const CSRF_COOKIE = 'ledgerly_csrf';

export interface AccessPayload extends JwtPayload {
  sub: string;
  type: 'access';
}

export interface RefreshPayload extends JwtPayload {
  sub: string;
  type: 'refresh';
  jti: string;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, isTest ? 4 : 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(userId: string): string {
  return jwt.sign({ type: 'access' }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export function signRefreshToken(
  userId: string,
  jti = randomUUID(),
): { token: string; jti: string } {
  const token = jwt.sign({ type: 'refresh', jti }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: REFRESH_TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
  return { token, jti };
}

function parsePayload(token: string, secret: string): JwtPayload {
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || !payload.sub) {
    throw new Error('Invalid token payload');
  }
  return payload;
}

export function verifyAccessToken(token: string): AccessPayload {
  const payload = parsePayload(token, env.JWT_ACCESS_SECRET);
  if (payload.type !== 'access') throw new Error('Invalid token type');
  return payload as AccessPayload;
}

export function verifyRefreshToken(token: string): RefreshPayload {
  const payload = parsePayload(token, env.JWT_REFRESH_SECRET);
  if (payload.type !== 'refresh' || typeof payload.jti !== 'string') {
    throw new Error('Invalid token type');
  }
  return payload as RefreshPayload;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

function cookieBase(): CookieOptions {
  const isCrossOriginHttps =
    isProduction && allowedOrigins.some((origin) => origin.startsWith('https://'));
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isCrossOriginHttps ? 'none' : 'lax',
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(response: Response, accessToken: string, refreshToken: string) {
  response.cookie(ACCESS_COOKIE, accessToken, {
    ...cookieBase(),
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
  response.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieBase(),
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function setCsrfCookie(response: Response, token: string) {
  response.cookie(CSRF_COOKIE, token, {
    ...cookieBase(),
    httpOnly: false,
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(response: Response) {
  response.clearCookie(ACCESS_COOKIE, cookieBase());
  response.clearCookie(REFRESH_COOKIE, cookieBase());
  response.clearCookie(CSRF_COOKIE, { ...cookieBase(), httpOnly: false });
}

export function refreshExpiryDate(): Date {
  return new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);
}
