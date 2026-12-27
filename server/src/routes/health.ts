import { Router } from 'express';
import { databaseStatus } from '../db/connect.js';

export const healthRouter = Router();

healthRouter.get('/', (_request, response) => {
  const database = databaseStatus();
  response.status(database === 'connected' ? 200 : 503).json({
    status: database === 'connected' ? 'ok' : 'degraded',
    service: 'invo-api',
    version: '1.0.0',
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});
