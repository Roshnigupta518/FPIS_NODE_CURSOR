/**
 * Server bootstrap.
 *
 *  1. Loads .env
 *  2. Verifies the DB is reachable (fail-fast on bad config)
 *  3. Starts the HTTP listener
 *  4. Installs graceful-shutdown hooks
 */

'use strict';

require('dotenv').config();

const app = require('./app');
const {testConnection, closePool} = require('./config/db');

const PORT = Number(process.env.PORT) || 8082;

const start = async () => {
  try {
    await testConnection();
    // eslint-disable-next-line no-console
    console.log('✓ SQL Server connection OK');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('✗ SQL Server connection failed:', err.message);
    process.exit(1);
  }

  const server = app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`✓ Family Welfare API running at http://localhost:${PORT}`);
  });

  const shutdown = signal => async () => {
    // eslint-disable-next-line no-console
    console.log(`\n${signal} received → shutting down...`);
    server.close(async () => {
      try {
        await closePool();
      } catch (_e) {
        /* ignore */
      }
      process.exit(0);
    });
    // hard-stop after 10s
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', shutdown('SIGINT'));
  process.on('SIGTERM', shutdown('SIGTERM'));
};

start();
