/**
 * Seed runner (SQL Server).
 *
 * Inserts a small set of demo facilities, schemes, and users.
 *
 * Idempotent: clears the tables in FK-safe order and reseeds the
 * IDENTITY counters so a re-run lines up cleanly with the seeded ids
 * (CHC Berasia → id 4, District Hospital Bhopal → id 1, etc.).
 *
 * Passwords are hashed with bcryptjs at runtime, so changing
 * DEMO_PASSWORD here is enough — no pre-baked hashes to keep in sync.
 *
 * Usage: `npm run db:seed`
 */

'use strict';

const bcrypt = require('bcryptjs');
const sql = require('mssql');
require('dotenv').config();

const DEMO_PASSWORD = 'password123';

const FACILITIES = [
  ['District Hospital Bhopal',      'district',  'Bhopal'],
  ['Gandhi Medical College Bhopal', 'medical',   'Bhopal'],
  ['Civil Hospital Berasia',        'civil',     'Bhopal'],
  ['CHC Berasia',                   'chc',       'Bhopal'],
  ['CH Bairagarh',                  'ch',        'Bhopal'],
  ['PHC Phanda',                    'phc',       'Bhopal'],
  ['Sub-Centre Khajuri',            'subcenter', 'Bhopal'],
  ['District Hospital Indore',      'district',  'Indore'],
  ['MGM Medical College Indore',    'medical',   'Indore'],
  ['CHC Mhow',                      'chc',       'Indore'],
];

const SCHEMES = [
  ['पुरुष नसबंदी',                   'NSV',    'district,medical,chc'],
  ['महिला नसबंदी',                   'FST',    'district,medical,civil,chc,ch'],
  ['अंतरा गर्भनिरोधक इंजेक्शन',       'ANT',    'district,medical,civil,chc,ch,phc'],
  ['प्रसव पश्चात आईयूसीडी इंसर्शन',   'PPIUCD', 'district,medical,civil,chc,ch'],
  ['परिवार नियोजन क्षतिपूर्ति योजना', 'FPCS',   'district,medical,civil,chc,ch,phc'],
];

const config = {
  server:   process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 1433,
  user:     process.env.DB_USER     || 'sa',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'family_welfare',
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
  const pool = await new sql.ConnectionPool(config).connect();
  try {
    // eslint-disable-next-line no-console
    console.log('→ clearing existing rows...');
    // Children first to satisfy FK constraints.
    await pool.request().batch(`
      DELETE FROM dbo.beneficiaries;
      DELETE FROM dbo.users;
      DELETE FROM dbo.schemes;
      DELETE FROM dbo.facilities;
    `);

    // Reseed IDENTITY columns so a fresh seed always lines up with the
    // ids referenced below (CHC Berasia = 4, etc.).
    await pool.request().batch(`
      DBCC CHECKIDENT ('dbo.beneficiaries', RESEED, 0);
      DBCC CHECKIDENT ('dbo.users',         RESEED, 0);
      DBCC CHECKIDENT ('dbo.schemes',       RESEED, 0);
      DBCC CHECKIDENT ('dbo.facilities',    RESEED, 0);
    `);

    // eslint-disable-next-line no-console
    console.log('→ inserting facilities...');
    for (const [facilityName, facilityType, district] of FACILITIES) {
      await pool
        .request()
        .input('name',     sql.NVarChar(150), facilityName)
        .input('type',     sql.NVarChar(20),  facilityType)
        .input('district', sql.NVarChar(100), district)
        .query(
          `INSERT INTO dbo.facilities (facility_name, facility_type, district_name)
           VALUES (@name, @type, @district)`,
        );
    }

    // eslint-disable-next-line no-console
    console.log('→ inserting schemes...');
    for (const [schemeName, schemeCode, allowed] of SCHEMES) {
      await pool
        .request()
        .input('name',    sql.NVarChar(150), schemeName)
        .input('code',    sql.NVarChar(20),  schemeCode)
        .input('allowed', sql.NVarChar(255), allowed)
        .query(
          `INSERT INTO dbo.schemes (scheme_name, scheme_code, allowed_facility_types)
           VALUES (@name, @code, @allowed)`,
        );
    }

    // eslint-disable-next-line no-console
    console.log('→ hashing demo password and inserting users...');
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const users = [
      ['Block User',    '9000000001', hash, 'block',    4],
      ['District User', '9000000002', hash, 'district', 1],
      ['Medical User',  '9000000003', hash, 'medical',  2],
    ];
    for (const [name, mobile, pw, role, facilityId] of users) {
      await pool
        .request()
        .input('name',       sql.NVarChar(120), name)
        .input('mobile',     sql.NVarChar(15),  mobile)
        .input('password',   sql.NVarChar(255), pw)
        .input('role',       sql.NVarChar(20),  role)
        .input('facilityId', sql.Int,           facilityId)
        .query(
          `INSERT INTO dbo.users (name, mobile, password, role, facility_id)
           VALUES (@name, @mobile, @password, @role, @facilityId)`,
        );
    }

    // eslint-disable-next-line no-console
    console.log(`✓ seed complete. Demo login password: ${DEMO_PASSWORD}`);
    // eslint-disable-next-line no-console
    console.log('  - block    : 9000000001');
    // eslint-disable-next-line no-console
    console.log('  - district : 9000000002');
    // eslint-disable-next-line no-console
    console.log('  - medical  : 9000000003');
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('✗ seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.close();
  }
})();
