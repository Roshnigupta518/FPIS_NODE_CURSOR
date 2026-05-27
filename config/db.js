/**
 * Microsoft SQL Server connection pool.
 *
 * Uses the `mssql` package (which wraps `tedious`) and exposes:
 *
 *   getPool()     → lazily-created singleton ConnectionPool, awaited.
 *   query`...`    → tagged-template wrapper around pool.request().query.
 *                   Returns the raw mssql result object so models can read
 *                   `.recordset` (rows), `.rowsAffected` and `.recordsets`.
 *   sql           → re-export of the `mssql` namespace for explicit type
 *                   binding (e.g. `pool.request().input('x', sql.Int, 1)`).
 *   testConnection() → ping; called once at server boot so a misconfigured
 *                   .env fails fast instead of bleeding into the first
 *                   request.
 *   closePool()   → graceful shutdown helper.
 *
 * NOTE: Unlike mysql2, mssql:
 *   - uses named parameters (`@id`) instead of `?`,
 *   - returns rows on `result.recordset` rather than a destructured array,
 *   - has no `LIMIT/OFFSET` → use `OFFSET .. ROWS FETCH NEXT .. ROWS ONLY`.
 *
 * All quirks live here / in the models; controllers stay unchanged.
 */

'use strict';

const sql = require('mssql');
require('dotenv').config();

const baseConfig = {
  server:   process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 1433,
  user:     process.env.DB_USER     || 'sa',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'family_welfare',
  options: {
    // Required for Azure SQL / SQL Edge running with self-signed certs.
    trustServerCertificate:
      String(process.env.DB_TRUST_SERVER_CERTIFICATE || 'true') === 'true',
    encrypt:
      String(process.env.DB_ENCRYPT || 'false') === 'true',
    enableArithAbort: true,
    // Return native JS Date objects, not strings.
    useUTC: true,
  },
  pool: {
    max: Number(process.env.DB_CONNECTION_LIMIT) || 10,
    min: 0,
    idleTimeoutMillis: 30_000,
  },
  connectionTimeout: 15_000,
  requestTimeout:    30_000,
};

let poolPromise = null;

/**
 * Lazily build (and cache) the connection pool. Re-using one ConnectionPool
 * across the whole process is the recommended pattern for `mssql`.
 */
const getPool = () => {
  if (!poolPromise) {
    const pool = new sql.ConnectionPool(baseConfig);
    poolPromise = pool
      .connect()
      .then(p => {
        p.on('error', err => {
          // eslint-disable-next-line no-console
          console.error('[mssql pool error]', err);
        });
        return p;
      })
      .catch(err => {
        // Reset so the next request can attempt a fresh connection.
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
};

/**
 * Tagged-template query helper.
 *
 * Example:
 *   const r = await query`SELECT * FROM users WHERE id = ${id}`;
 *   const user = r.recordset[0];
 *
 * The `mssql` driver inspects each interpolated value, picks an appropriate
 * SQL type (with NVARCHAR for JS strings → Hindi-safe), and emits a
 * parameterized query. There is no string concatenation under the hood.
 */
const query = async (strings, ...values) => {
  const pool = await getPool();
  return pool.request().query(strings, ...values);
};

/**
 * Build a fresh request when you need explicit type binding or to inject
 * multiple parameters by name (e.g. for dynamic WHERE clauses).
 */
const request = async () => {
  const pool = await getPool();
  return pool.request();
};

const testConnection = async () => {
  const pool = await getPool();
  await pool.request().query('SELECT 1 AS ok');
};

const closePool = async () => {
  if (!poolPromise) return;
  try {
    const pool = await poolPromise;
    await pool.close();
  } finally {
    poolPromise = null;
  }
};

module.exports = {
  sql,
  getPool,
  query,
  request,
  testConnection,
  closePool,
};
