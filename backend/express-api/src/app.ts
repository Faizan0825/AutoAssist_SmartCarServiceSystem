import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { ENV } from './config/environment.js';
import apiRouter from './routes/index.js';
import { errorHandler } from './middlewares/error.middleware.js';

export function createApp(): Application {
  const app = express();

  // Security and utilities
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow mobile apps (which may send no origin header) or listed origins
        if (!origin || ENV.ALLOWED_ORIGINS.includes(origin) || origin.startsWith('http://localhost:')) {
          callback(null, true);
        } else {
          callback(null, true); // Dev relaxed
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '3mb' })); // service requests carry up to 3 compressed photos
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan(ENV.NODE_ENV === 'development' ? 'dev' : 'combined'));

  // Root API Info Route
  app.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'AUTO ASSIST SMART CAR SERVICE SYSTEM — Express API',
      version: '2.0',
      webPortal: 'http://localhost:3000',
      healthCheck: 'http://localhost:5000/api/v1/health',
      endpoints: [
        '/api/v1/auth',
        '/api/v1/vehicles',
        '/api/v1/services',
        '/api/v1/diagnosis',
        '/api/v1/requests',
        '/api/v1/bids',
        '/api/v1/repair-history',
        '/api/v1/parts',
        '/api/v1/reviews',
        '/api/v1/chat',
        '/api/v1/complaints',
        '/api/v1/notifications',
        '/api/v1/admin',
      ],
    });
  });

  // Main API Router
  app.use('/api/v1', apiRouter);

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
}
