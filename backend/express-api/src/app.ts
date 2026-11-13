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

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan(ENV.NODE_ENV === 'development' ? 'dev' : 'combined'));

  // Main API Router
  app.use('/api/v1', apiRouter);

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
}
