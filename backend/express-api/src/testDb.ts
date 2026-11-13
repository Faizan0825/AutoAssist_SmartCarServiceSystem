import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';
import { UserModel } from './models/user.model.js';

async function testConnection() {
  logger.info('--- MongoDB Atlas Connection Test ---');
  await connectDatabase();

  const state = mongoose.connection.readyState;
  // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
  if (state === 1) {
    logger.info('✅ Mongoose connected successfully to Atlas!');
    logger.info(`Host: ${mongoose.connection.host}`);
    logger.info(`Database Name: ${mongoose.connection.name}`);

    // Ping the admin database
    const pingResult = await mongoose.connection.db?.admin().ping();
    logger.info('✅ Ping response:', pingResult);

    // Count users
    const count = await UserModel.countDocuments();
    logger.info(`Current registered users count: ${count}`);
  } else {
    logger.error(`❌ Mongoose failed to enter connected state (state code: ${state})`);
  }

  await disconnectDatabase();
  process.exit(0);
}

testConnection().catch((err) => {
  logger.error('❌ Connection test encountered fatal error:', err);
  process.exit(1);
});
