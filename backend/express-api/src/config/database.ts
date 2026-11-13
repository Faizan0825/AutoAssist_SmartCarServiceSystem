import dns from 'node:dns';
import mongoose from 'mongoose';
import { ENV } from './environment.js';
import { logger } from '../utils/logger.js';

// Resolve Node.js c-ares querySrv issue on Windows
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {
  // Ignore in environments where setting DNS servers is restricted
}

export async function connectDatabase(): Promise<void> {
  try {
    const mongoUri = ENV.MONGODB_URI;
    
    // Mask password in logs for security
    const maskedUri = mongoUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
    logger.info(`[MongoDB] Connecting to: ${maskedUri}`);

    mongoose.connection.on('connected', () => {
      logger.info(`[MongoDB] Successfully connected to database: ${mongoose.connection.name}`);
    });

    mongoose.connection.on('error', (err) => {
      logger.error('[MongoDB] Connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('[MongoDB] Connection disconnected.');
    });

    await mongoose.connect(mongoUri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 10000,
    });

    logger.info(`[MongoDB] Database connection established successfully.`);
  } catch (error) {
    logger.error('[MongoDB] Database connection failed:', error);
    if (ENV.NODE_ENV === 'production') {
      process.exit(1);
    }
    throw error;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  logger.info('[MongoDB] Database disconnected cleanly.');
}
