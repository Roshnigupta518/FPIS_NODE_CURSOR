/**
 * Scheme model.
 *
 * The `allowed_facility_types` column is a CSV (e.g. "chc,ch,phc"),
 * so `findByFacilityType(type)` filters at the DB level.
 *
 * SQL Server has no FIND_IN_SET. We emulate it portably with
 * CHARINDEX on a comma-sentinel-padded string:
 *
 *   CHARINDEX(',chc,', ',district,medical,chc,') > 0
 *
 * That matches whole tokens only (no substring false-positives).
 */

'use strict';

const {query} = require('../config/db');

const findAll = async () => {
  const r = await query`
    SELECT id, scheme_name, scheme_code, allowed_facility_types, created_at
      FROM dbo.schemes
     ORDER BY id
  `;
  return r.recordset;
};

const findById = async id => {
  const r = await query`
    SELECT TOP (1)
           id, scheme_name, scheme_code, allowed_facility_types, created_at
      FROM dbo.schemes
     WHERE id = ${Number(id)}
  `;
  return r.recordset[0] || null;
};

const findByFacilityType = async facilityType => {
  const r = await query`
    SELECT id, scheme_name, scheme_code, allowed_facility_types, created_at
      FROM dbo.schemes
     WHERE CHARINDEX(
             N',' + ${facilityType} + N',',
             N',' + allowed_facility_types + N','
           ) > 0
     ORDER BY id
  `;
  return r.recordset;
};

module.exports = {findAll, findById, findByFacilityType};
