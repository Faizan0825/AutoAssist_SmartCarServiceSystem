import { startServer } from './startServer.js';
import { logger } from './utils/logger.js';

startServer()
  .then((server) => {
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.once(signal, () => void server.stop().finally(() => process.exit(0)));
    }
  })
  .catch((error) => {
    logger.error('The API could not start:', error.message);
    process.exit(1);
  });