import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestIdMiddleware } from './middleware/requestId';
import { healthRouter } from './modules/health/health.routes';

// Build and export Express app without calling .listen() so integration tests
// can import `app` directly via Supertest without binding a network port.
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(requestIdMiddleware);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => String(req.id ?? ''),
      autoLogging: {
        ignore: (req) => req.url === '/api/v1/health/live',
      },
    })
  );

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow native mobile / curl requests with no Origin header.
        if (!origin) return callback(null, true);
        if (env.CORS_ALLOWED_ORIGINS.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  // Versioned API routes
  app.use('/api/v1/health', healthRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
