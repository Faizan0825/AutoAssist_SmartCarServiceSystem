import cors from 'cors';
import express, { Application } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { ENV } from './config/environment.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { apiLimit } from './middlewares/rateLimit.middleware.js';
import { refuseOperators } from './middlewares/validate.middleware.js';
import apiRouter from './routes/index.js';
import { HttpError } from './utils/httpError.js';

/** The mobile app sends no origin. During development every page on this computer is allowed. */
export const isAllowedOrigin = (origin?: string): boolean =>
  !origin ||
  ENV.ALLOWED_ORIGINS.includes(origin) ||
  (ENV.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));

export function createApp(): Application {
  const app = express();
  app.set('trust proxy', ENV.TRUST_PROXY);
  // Query values are always text, so they can't carry database operators
  app.set('query parser', 'simple');

  app.use(helmet());
  app.use(cors({ origin: (origin, done) => done(null, isAllowedOrigin(origin)), exposedHeaders: ['Content-Disposition'] }));
  if (ENV.NODE_ENV !== 'test') app.use(morgan(ENV.NODE_ENV === 'development' ? 'dev' : 'combined'));
  app.use('/api/v1', apiLimit);
  app.use(express.json({ limit: '3mb' })); // the website sends up to three small photos inside a request
  app.use(refuseOperators);

  app.get('/', (_req, res) => {
    res.json({ status: 'ok', service: 'AutoAssist API', version: '3.0', health: '/api/v1/health' });
  });
  app.use('/api/v1', apiRouter);
  app.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
