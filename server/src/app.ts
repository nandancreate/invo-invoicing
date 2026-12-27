import type {} from './types/express.js';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { allowedOrigins, isProduction } from './config/env.js';
import { ApiError } from './lib/api-error.js';
import { requireCsrf } from './middleware/csrf.js';
import { aiRouter } from './routes/ai.js';
import { authRouter } from './routes/auth.js';
import { clientsRouter } from './routes/clients.js';
import { healthRouter } from './routes/health.js';
import { invoicesRouter } from './routes/invoices.js';
import { meRouter } from './routes/me.js';
import { publicRouter } from './routes/public.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((request, response, next) => {
    const requestOrigin = request.get('origin')?.replace(/\/+$/, '');
    if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
      response.setHeader('Access-Control-Allow-Origin', requestOrigin);
      response.setHeader('Vary', 'Origin');
      response.setHeader('Access-Control-Allow-Credentials', 'true');
      response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-CSRF-Token');
    }
    if (request.method === 'OPTIONS') {
      response.status(204).end();
      return;
    }
    next();
  });
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/public', publicRouter);
  app.use('/api', requireCsrf);

  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/clients', clientsRouter);
  app.use('/api/invoices', invoicesRouter);
  app.use('/api/ai', aiRouter);

  app.use('/api', (_request, response) => {
    response.status(404).json({ message: 'API route not found' });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof ApiError) {
      response.status(error.status).json({
        message: error.message,
        ...(error.code ? { code: error.code } : {}),
        ...(error.details !== undefined ? { details: error.details } : {}),
      });
      return;
    }

    if (error instanceof ZodError) {
      response.status(400).json({
        message: 'Check the highlighted fields and try again.',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }

    if (typeof error === 'object' && error !== null) {
      const candidate = error as {
        name?: string;
        code?: number;
        message?: string;
        errors?: Record<string, { message?: string }>;
      };

      if (candidate.name === 'ValidationError') {
        response.status(400).json({
          message:
            Object.values(candidate.errors ?? {})[0]?.message ?? 'The submitted data is invalid',
        });
        return;
      }

      if (candidate.name === 'CastError') {
        response.status(400).json({ message: 'The submitted identifier is invalid' });
        return;
      }

      if (candidate.code === 11000) {
        response.status(409).json({ message: 'That value is already in use' });
        return;
      }
    }

    console.error('[api] Unhandled error:', error);
    response.status(500).json({
      message: 'Something went wrong',
      ...(isProduction ? {} : { debug: error instanceof Error ? error.message : String(error) }),
    });
  };

  app.use(errorHandler);

  return app;
}
