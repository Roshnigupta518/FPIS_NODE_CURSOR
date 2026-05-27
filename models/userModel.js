/**
 * User model — all DB I/O for the `users` table.
 *
 * Every method returns a Promise. Controllers should call these
 * methods rather than writing SQL inline.
 *
 * SQL Server notes:
 *   - `query` (from config/db) is a tagged-template wrapper that turns
 *     `${value}` into a named parameter, so all values are bound, not
 *     concatenated.
 *   - Results are returned as `result.recordset` (array of rows).
 *   - To recover the auto-generated id we use `OUTPUT INSERTED.id`.
 */

'use strict';

const {query} = require('../config/db');

const findByMobile = async mobile => {
  const r = await query`
    SELECT TOP (1)
           id, name, mobile, password, role, facility_id, created_at
      FROM dbo.users
     WHERE mobile = ${mobile}
  `;
  return r.recordset[0] || null;
};

const findById = async id => {
  const r = await query`
    SELECT TOP (1)
           id, name, mobile, role, facility_id, created_at
      FROM dbo.users
     WHERE id = ${Number(id)}
  `;
  return r.recordset[0] || null;
};

const create = async ({name, mobile, passwordHash, role, facilityId = null}) => {
  const r = await query`
    INSERT INTO dbo.users (name, mobile, password, role, facility_id)
    OUTPUT INSERTED.id
    VALUES (${name}, ${mobile}, ${passwordHash}, ${role}, ${facilityId})
  `;
  const newId = r.recordset[0].id;
  return findById(newId);
};

module.exports = {findByMobile, findById, create};
