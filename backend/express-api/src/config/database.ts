import dns from 'node:dns';
import mongoose from 'mongoose';
import { runMigrations } from '../migrations.js';
import { prepareCatalog } from '../services/catalog.service.js';
import { logger } from '../utils/logger.js';
import { ENV } from './environment.js';

// Several updates are pipelines (an array of stages), so that they read and change a record in one step
mongoose.set('updatePipeline', true);

// Node can't resolve mongodb+srv addresses with some Windows DNS settings
if (ENV.MONGODB_URI.startsWith('mongodb+srv:') && process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
}

let temporaryServer: { stop: () => Promise<unknown> } | null = null;

/** True while the API runs on the in-memory development database. */
export const usesTemporaryDatabase = (): boolean => temporaryServer !== null;

async function startTemporaryDatabase(): Promise<void> {
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  // Bookings use transactions, which MongoDB offers only on a replica set
  const server = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  temporaryServer = server;
  await mongoose.connect(server.getUri('autoassist_db'), { autoIndex: false });
}

async function assertTransactions(): Promise<void> {
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw new Error(
      'This MongoDB server does not support transactions. Use MongoDB Atlas, or start the server as a replica set (see docs/SETUP.md).'
    );
  }
}

export async function connectDatabase(): Promise<void> {
  mongoose.connection.on('error', (error) => logger.error('[MongoDB]', error));
  mongoose.connection.on('disconnected', () => logger.warn('[MongoDB] Disconnected'));

  if (ENV.NODE_ENV === 'test') {
    await startTemporaryDatabase();
  } else {
    try {
      await mongoose.connect(ENV.MONGODB_URI, { autoIndex: false, serverSelectionTimeoutMS: 8000 });
      logger.info(`[MongoDB] Connected to ${mongoose.connection.name}`);
    } catch (error: any) {
      if (ENV.NODE_ENV === 'production') throw error;
      logger.warn(`[MongoDB] Could not connect: ${String(error.message).slice(0, 120)}`);
      logger.warn('[MongoDB] Using a TEMPORARY database with demo data. Everything is lost when the API stops.');
      logger.warn('[MongoDB] To keep data, allow this computer in MongoDB Atlas under Network Access.');
      await startTemporaryDatabase();
    }
    if (!usesTemporaryDatabase()) await assertTransactions();
  }

  await runMigrations();
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
  await prepareCatalog();
  if (usesTemporaryDatabase() && ENV.NODE_ENV !== 'test') {
    const { seedDemoData } = await import('./devSeed.js');
    if (await seedDemoData()) await loadWorkshopSample();
  }
}

/** The workshop's real job records, when the sheet is in data/, so the temporary database shows them too. */
async function loadWorkshopSample(): Promise<void> {
  const { readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  // src/config and dist/config are both two folders below the API's own folder
  const sheet = await readFile(join(__dirname, '..', '..', 'data', 'workshop_jobs_raw.csv'), 'utf8').catch(() => null);
  if (!sheet) return;
  const { readWorkshopSheet } = await import('../import/workshopRecords.js');
  const { loadWorkshopJobs } = await import('../import/loadWorkshop.js');
  const summary = await loadWorkshopJobs(readWorkshopSheet(sheet).jobs);
  logger.info(`[Demo data] Workshop records: ${summary.paidJobs} paid jobs of ${summary.mechanics} mechanics for ${summary.customers} customers`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  await temporaryServer?.stop();
  temporaryServer = null;
}
