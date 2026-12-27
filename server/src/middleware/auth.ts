import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ACCESS_COOKIE, verifyAccessToken } from '../lib/auth.js';

export const requireAuth: RequestHandler = (request, response, next) => {
  const token = (request.cookies as Record<string, string | undefined>)[ACCESS_COOKIE];
  if (!token) {
    response.status(401).json({ message: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    request.userId = payload.sub;
    next();
  } catch (error) {
    response.status(401).json({
      message: 'Your session has expired',
      code: error instanceof jwt.TokenExpiredError ? 'ACCESS_TOKEN_EXPIRED' : 'UNAUTHORIZED',
    });
  }
};
