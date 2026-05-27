/**
 * Beneficiary model (SQL Server).
 *
 * All queries are parameterized, all updates use whitelisted fields,
 * and list queries join schemes + facilities so the API returns rich
 * objects the mobile app can render directly.
 *
 * The list supports:
 *   - pagination       (page, limit)  → OFFSET .. ROWS FETCH NEXT .. ROWS ONLY
 *   - search           (name | samagra_id | mobile)
 *   - status filter
 *   - scheme filter
 *   - facility filter
 *   - date range       (dateFrom, dateTo) over created_at
 *   - createdBy filter (so non-admin users only see their own rows)
 *
 * SQL Server notes vs. MySQL:
 *   - `?` placeholders → named `@params` via `request.input()`.
 *   - `result.insertId` → `OUTPUT INSERTED.id` clause + read recordset.
 *   - `LIMIT/OFFSET`   → `ORDER BY ... OFFSET ... ROWS FETCH NEXT ... ROWS ONLY`.
 *   - `affectedRows`   → `result.rowsAffected[0]`.
 */

'use strict';

const {sql, query, request} = require('../config/db');

const BASE_SELECT = `
  SELECT b.id,
         b.beneficiary_name,
         b.age,
         b.father_husband_name,
         b.samagra_id,
         b.mobile,
         b.address,
         b.scheme_id,
         s.scheme_name,
         s.scheme_code,
         b.facility_id,
         f.facility_name,
         f.facility_type,
         b.doctor_name,
         b.procedure_date,
         b.follow_up_date,
         b.claim_id,
         b.auth_status,
         b.face_auth_image,
         b.created_by,
         b.created_at,
         b.updated_at
    FROM dbo.beneficiaries b
    JOIN dbo.schemes    s ON s.id = b.scheme_id
    JOIN dbo.facilities f ON f.id = b.facility_id
`;

const findById = async id => {
  const req = await request();
  req.input('id', sql.Int, Number(id));
  const r = await req.query(`${BASE_SELECT} WHERE b.id = @id`);
  return r.recordset[0] || null;
};

/**
 * Paginated list with multi-field filters.
 *
 * Returns: { items, total, page, limit, totalPages }
 */
const list = async (filters = {}) => {
  const {
    page = 1,
    limit = 10,
    search,
    status,
    schemeId,
    facilityId,
    dateFrom,
    dateTo,
    createdBy,
  } = filters;

  const where = [];

  // Build a request that holds every bound parameter so both the COUNT
  // and the page query can re-use the same bindings.
  const buildRequest = async () => {
    const req = await request();
    if (search) {
      req.input('search', sql.NVarChar(120), `%${search}%`);
      where.push(
        '(b.beneficiary_name LIKE @search OR b.samagra_id LIKE @search OR b.mobile LIKE @search)',
      );
    }
    if (status) {
      req.input('status', sql.NVarChar(20), status);
      where.push('b.auth_status = @status');
    }
    if (schemeId) {
      req.input('schemeId', sql.Int, Number(schemeId));
      where.push('b.scheme_id = @schemeId');
    }
    if (facilityId) {
      req.input('facilityId', sql.Int, Number(facilityId));
      where.push('b.facility_id = @facilityId');
    }
    if (dateFrom) {
      req.input('dateFrom', sql.DateTime2, new Date(`${dateFrom}T00:00:00Z`));
      where.push('b.created_at >= @dateFrom');
    }
    if (dateTo) {
      req.input('dateTo', sql.DateTime2, new Date(`${dateTo}T23:59:59Z`));
      where.push('b.created_at <= @dateTo');
    }
    if (createdBy) {
      req.input('createdBy', sql.Int, Number(createdBy));
      where.push('b.created_by = @createdBy');
    }
    return req;
  };

  // -- count --------------------------------------------------------------
  const countReq = await buildRequest();
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const countResult = await countReq.query(
    `SELECT COUNT(*) AS total FROM dbo.beneficiaries b ${whereSql}`,
  );
  const total = countResult.recordset[0].total;

  // -- page ---------------------------------------------------------------
  const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
  const safePage  = Math.max(1, parseInt(page, 10) || 1);
  const offset    = (safePage - 1) * safeLimit;

  // Re-bind for the page request (the previous request is consumed by
  // its query call). `where` is already built; we just rebuild bindings.
  // Reset `where` so buildRequest doesn't double-append.
  where.length = 0;
  const pageReq = await buildRequest();
  pageReq.input('offset', sql.Int, offset);
  pageReq.input('limit',  sql.Int, safeLimit);

  const pageResult = await pageReq.query(`
    ${BASE_SELECT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY b.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
  `);

  return {
    items: pageResult.recordset,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
};

const create = async data => {
  const {
    beneficiary_name,
    age,
    father_husband_name,
    samagra_id,
    mobile = null,
    address = null,
    scheme_id,
    facility_id,
    doctor_name,
    procedure_date = null,
    follow_up_date = null,
    claim_id = null,
    auth_status = 'PENDING_AUTH',
    face_auth_image = null,
    created_by,
  } = data;

  const req = await request();
  req
    .input('beneficiary_name',    sql.NVarChar(120), beneficiary_name)
    .input('age',                 sql.TinyInt,       Number(age))
    .input('father_husband_name', sql.NVarChar(120), father_husband_name)
    .input('samagra_id',          sql.NVarChar(20),  samagra_id)
    .input('mobile',              sql.NVarChar(15),  mobile)
    .input('address',             sql.NVarChar(255), address)
    .input('scheme_id',           sql.Int,           Number(scheme_id))
    .input('facility_id',         sql.Int,           Number(facility_id))
    .input('doctor_name',         sql.NVarChar(120), doctor_name)
    .input('procedure_date',      sql.Date,          procedure_date ? new Date(procedure_date) : null)
    .input('follow_up_date',      sql.Date,          follow_up_date ? new Date(follow_up_date) : null)
    .input('claim_id',            sql.NVarChar(30),  claim_id)
    .input('auth_status',         sql.NVarChar(20),  auth_status)
    .input('face_auth_image',     sql.NVarChar(255), face_auth_image)
    .input('created_by',          sql.Int,           Number(created_by));

  const r = await req.query(`
    INSERT INTO dbo.beneficiaries
      (beneficiary_name, age, father_husband_name, samagra_id, mobile, address,
       scheme_id, facility_id, doctor_name, procedure_date, follow_up_date,
       claim_id, auth_status, face_auth_image, created_by)
    OUTPUT INSERTED.id
    VALUES
      (@beneficiary_name, @age, @father_husband_name, @samagra_id, @mobile, @address,
       @scheme_id, @facility_id, @doctor_name, @procedure_date, @follow_up_date,
       @claim_id, @auth_status, @face_auth_image, @created_by)
  `);

  return findById(r.recordset[0].id);
};

// (column, mssql-type) pairs. Anything not on this list is silently
// ignored — protects against mass-assignment through PATCH bodies.
const UPDATE_FIELDS = [
  ['beneficiary_name',    sql.NVarChar(120)],
  ['age',                 sql.TinyInt],
  ['father_husband_name', sql.NVarChar(120)],
  ['samagra_id',          sql.NVarChar(20)],
  ['mobile',              sql.NVarChar(15)],
  ['address',             sql.NVarChar(255)],
  ['scheme_id',           sql.Int],
  ['facility_id',         sql.Int],
  ['doctor_name',         sql.NVarChar(120)],
  ['procedure_date',      sql.Date],
  ['follow_up_date',      sql.Date],
  ['claim_id',            sql.NVarChar(30)],
  ['auth_status',         sql.NVarChar(20)],
  ['face_auth_image',     sql.NVarChar(255)],
];

const coerceForType = (type, value) => {
  if (value === null || value === undefined) return null;
  if (type === sql.Date || type === sql.DateTime2) {
    return value instanceof Date ? value : new Date(value);
  }
  if (type === sql.Int || type === sql.TinyInt) {
    return Number(value);
  }
  return value;
};

const update = async (id, patch) => {
  const req = await request();
  req.input('id', sql.Int, Number(id));

  const setParts = [];
  for (const [col, type] of UPDATE_FIELDS) {
    if (patch[col] !== undefined) {
      req.input(col, type, coerceForType(type, patch[col]));
      setParts.push(`${col} = @${col}`);
    }
  }
  if (!setParts.length) return findById(id);

  await req.query(`
    UPDATE dbo.beneficiaries
       SET ${setParts.join(', ')}
     WHERE id = @id
  `);
  return findById(id);
};

const remove = async id => {
  const req = await request();
  req.input('id', sql.Int, Number(id));
  const r = await req.query('DELETE FROM dbo.beneficiaries WHERE id = @id');
  return (r.rowsAffected[0] || 0) > 0;
};

const updateAuth = async (id, {auth_status, face_auth_image}) => {
  const req = await request();
  req
    .input('id',          sql.Int,           Number(id))
    .input('auth_status', sql.NVarChar(20),  auth_status);

  const setParts = ['auth_status = @auth_status'];
  if (face_auth_image !== undefined) {
    req.input('face_auth_image', sql.NVarChar(255), face_auth_image);
    setParts.push('face_auth_image = @face_auth_image');
  }

  await req.query(`
    UPDATE dbo.beneficiaries
       SET ${setParts.join(', ')}
     WHERE id = @id
  `);
  return findById(id);
};

module.exports = {findById, list, create, update, remove, updateAuth};
