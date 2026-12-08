import { seedDemoData } from './config/devSeed.js';
import { connectDatabase, disconnectDatabase, usesTemporaryDatabase } from './config/database.js';
import { logger } from './utils/logger.js';

/** Fills an EMPTY development database with demo accounts. Existing data is never touched. */
async function seed() {
  await connectDatabase();
  if (usesTemporaryDatabase()) throw new Error('The configured database could not be reached, so nothing was saved');
  if (!(await seedDemoData())) logger.warn('The database already contains accounts, so nothing was changed.');
  await disconnectDatabase();
}

seed().then(
  () => process.exit(0),
  (error) => {
    logger.error(error.message);
    process.exit(1);
  }
);
