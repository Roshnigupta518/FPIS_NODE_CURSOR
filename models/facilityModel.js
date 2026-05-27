/**
 * Facility model.
 *
 * `findForRole` encapsulates the role-based facility-list rule:
 *   - block    → CHC, CH, PHC
 *   - district → district hospitals
 *   - medical  → medical colleges
 *
 * SQL Server-specific notes:
 *   - There is no `?` placeholder; we use the `mssql` tagged-template
 *     `query` helper that auto-binds parameters.
 *   - For an IN (...) clause with a variable-length list we build a
 *     fresh `request` and bind each value as `@t0`, `@t1`, …
 */

'use strict';

const {query, request} = require('../config/db');

const ROLE_TYPE_MAP = {
  block:    ['chc', 'ch', 'phc'],
  district: ['district'],
  medical:  ['medical'],
};

const findById = async id => {
  const r = await query`
    SELECT TOP (1)
           id, facility_name, facility_type, district_name, created_at
      FROM dbo.facilities
     WHERE id = ${Number(id)}
  `;
  return r.recordset[0] || null;
};

const findAll = async () => {
  const r = await query`
    SELECT id, facility_name, facility_type, district_name, created_at
      FROM dbo.facilities
     ORDER BY facility_type, facility_name
  `;
  return r.recordset;
};

const findByType = async type => {
  const r = await query`
    SELECT id, facility_name, facility_type, district_name, created_at
      FROM dbo.facilities
     WHERE facility_type = ${type}
     ORDER BY facility_name
  `;
  return r.recordset;
};

const findForRole = async role => {
  const types = ROLE_TYPE_MAP[role] || [];
  if (!types.length) return [];

  // Build a parameterized IN-list (no string interpolation of values).
  const req = await request();
  const placeholders = types
    .map((t, i) => {
      const key = `t${i}`;
      req.input(key, t);
      return `@${key}`;
    })
    .join(',');

  const r = await req.query(`
    SELECT id, facility_name, facility_type, district_name, created_at
      FROM dbo.facilities
     WHERE facility_type IN (${placeholders})
     ORDER BY facility_type, facility_name
  `);
  return r.recordset;
};

module.exports = {
  findById,
  findAll,
  findByType,
  findForRole,
  ROLE_TYPE_MAP,
};
