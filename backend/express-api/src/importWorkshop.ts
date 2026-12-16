import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { connectDatabase, disconnectDatabase, usesTemporaryDatabase } from './config/database.js';
import { ENV } from './config/environment.js';
import { loadWorkshopJobs } from './import/loadWorkshop.js';
import { cleanSheet, readWorkshopSheet } from './import/workshopRecords.js';
import { logger } from './utils/logger.js';

/**
 * npm run import:workshop [-- <file.csv>] [--clean-only] [--production]
 *
 * Cleans the workshop's job sheet (default data/workshop_jobs_raw.csv), writes the result next to it as
 * *_clean.csv, then loads it into the configured database, replacing an earlier import.
 * --clean-only writes the clean file and stops. --production is needed to load into a production database.
 */
async function main() {
  const args = process.argv.slice(2);
  const file = path.resolve(args.find((arg) => !arg.startsWith('--')) ?? 'data/workshop_jobs_raw.csv');
  const { jobs, problems } = readWorkshopSheet(await readFile(file, 'utf8'));

  const cleanFile = file.replace(/(_raw)?\.csv$/i, '_clean.csv');
  await writeFile(cleanFile, cleanSheet(jobs), 'utf8');
  const count = (test: (job: (typeof jobs)[number]) => boolean) => jobs.filter(test).length;
  logger.info(`[Workshop data] ${jobs.length} jobs read, ${problems.length} rows could not be read. Clean file: ${cleanFile}`);
  logger.info(
    `[Workshop data] Completed ${count((job) => job.state === 'Completed')}, in progress ${count((job) => job.state === 'In progress')}, ` +
      `pending ${count((job) => job.state === 'Pending')}. No mechanic: ${count((job) => !job.mechanic)}. ` +
      `No readable price: ${count((job) => job.total === null)}. Date read day-first without proof: ${count((job) => job.dateGuessed)}.`
  );
  for (const problem of problems.slice(0, 20)) logger.warn(`[Workshop data] ${problem}`);
  if (args.includes('--clean-only')) return;

  if (ENV.NODE_ENV === 'production' && !args.includes('--production')) {
    throw new Error('This is the production database. Add --production if the workshop records should really go there.');
  }
  await connectDatabase();
  try {
    if (usesTemporaryDatabase()) throw new Error('The configured database could not be reached, so nothing was saved');
    const summary = await loadWorkshopJobs(jobs);
    logger.info(`[Workshop data] Saved: ${JSON.stringify(summary)}`);
  } finally {
    await disconnectDatabase();
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    logger.error(error.message);
    process.exit(1);
  }
);
