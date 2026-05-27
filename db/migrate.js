/**
 * Migration runner (SQL Server / T-SQL).
 *
 * Reads db/schema.sql and applies it to the configured SQL Server.
 *
 * Implementation notes:
 *   - SQL Server batches are separated by a bare `GO` line. The mssql
 *     driver does not understand `GO`, so we split the file ourselves
 *     and run each chunk as its own batch.
 *   - The first batch (`CREATE DATABASE IF NOT EXISTS`) must run against
 *     the `master` database. We connect to `master` and rely on the
 *     `USE [family_welfare]` batch in schema.sql to switch context.
 *   - We force a single physical connection (pool.max = 1) so the `USE`
 *     statement persists for subsequent batches.
 *
 * Usage: `npm run db:migrate`
 */

'use strict';

const fs = require('fs');
const path = require('path');
const sql = require('mssql');
require('dotenv').config();

const config = {
  server:   process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 1433,
  user:     process.env.DB_USER     || 'sa',
  password: process.env.DB_PASSWORD || '',
  database: 'master',
  options: {
    trustServerCertificate:
      String(process.env.DB_TRUST_SERVER_CERTIFICATE || 'true') === 'true',
    encrypt:
      String(process.env.DB_ENCRYPT || 'false') === 'true',
  },
  pool: {max: 1, min: 0, idleTimeoutMillis: 30_000},
  connectionTimeout: 15_000,
  requestTimeout:    60_000,
};

(async () => {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  // Split into batches on bare GO lines (line-anchored, case-insensitive).
  const batches = schemaSql
    .split(/^\s*GO\s*$/im)
    .map(b => b.trim())
    .filter(b => b.length > 0);

  const pool = await new sql.ConnectionPool(config).connect();
  try {
    // eslint-disable-next-line no-console
    console.log(`→ applying schema.sql (${batches.length} batches)`);
    for (let i = 0; i < batches.length; i++) {
      try {
        await pool.request().batch(batches[i]);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(
          `✗ batch ${i + 1}/${batches.length} failed:\n${batches[i].slice(0, 200)}…\n`,
        );
        throw err;
      }
    }
    // eslint-disable-next-line no-console
    console.log('✓ schema applied successfully');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('✗ migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.close();
  }
})();
