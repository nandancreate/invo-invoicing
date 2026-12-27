import type { RequestHandler } from 'express';
import { CSRF_COOKIE, safeEqual } from '../lib/auth.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit cookie CSRF protection. The CSRF token is intentionally readable
 * by same-origin JavaScript while auth cookies remain HTTP-only.
 */
export const requireCsrf: RequestHandler = (request, response, next) => {
  if (safeMethods.has(request.method)) {
    next();
    return;
  }

  const cookieToken = (request.cookies as Record<string, string | undefined>)[CSRF_COOKIE];
  const headerToken = request.get('x-csrf-token');

  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    response.status(403).json({
      message: 'Security check failed. Refresh the page and try again.',
      code: 'CSRF_INVALID',
    });
    return;
  }

  next();
};
