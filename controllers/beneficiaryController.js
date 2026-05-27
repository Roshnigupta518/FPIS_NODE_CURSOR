/**
 * Beneficiary controller.
 *
 *  POST   /api/beneficiaries                 — create
 *  GET    /api/beneficiaries                 — paginated list (with filters)
 *  GET    /api/beneficiaries/:id             — fetch one
 *  PUT    /api/beneficiaries/:id             — update (whitelisted fields)
 *  DELETE /api/beneficiaries/:id             — delete
 *  POST   /api/beneficiaries/face-auth       — upload face image + set status
 *
 * Auth: every endpoint is mounted behind `protect` in beneficiaryRoutes.
 */

'use strict';

const beneficiaryModel = require('../models/beneficiaryModel');
const facilityModel = require('../models/facilityModel');
const schemeModel = require('../models/schemeModel');

const ApiError = require('../utils/ApiError');
const {success} = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const {validate} = require('../utils/validators');

const AUTH_STATUSES = ['PENDING_AUTH', 'AUTH_SUCCESS', 'AUTH_FAILED', 'SUBMITTED'];

/* -------------------------------------------------------------------------- */
/*  CREATE                                                                     */
/* -------------------------------------------------------------------------- */

const create = asyncHandler(async (req, res) => {
  const {errors, isValid} = validate(req.body, {
    beneficiary_name:    {required: true, type: 'name'},
    age:                 {required: true, type: 'age'},
    father_husband_name: {required: true, type: 'name'},
    samagra_id:          {required: true, type: 'samagra_id'},
    mobile:              {required: false, type: 'mobile'},
    scheme_id:           {required: true, type: 'number'},
    facility_id:         {required: true, type: 'number'},
    doctor_name:         {required: true, type: 'name'},
    procedure_date:      {required: false, type: 'date'},
    follow_up_date:      {required: false, type: 'date'},
    claim_id:            {required: false, type: 'claim_id'},
    auth_status:         {required: false, enum: AUTH_STATUSES},
  });
  if (!isValid) throw new ApiError(422, 'Validation failed', errors);

  // Referential checks → friendlier errors than a raw FK violation.
  const [scheme, facility] = await Promise.all([
    schemeModel.findById(req.body.scheme_id),
    facilityModel.findById(req.body.facility_id),
  ]);
  if (!scheme) throw new ApiError(404, 'Scheme not found');
  if (!facility) throw new ApiError(404, 'Facility not found');

  // Make sure the scheme is actually available at this facility type.
  const allowed = String(scheme.allowed_facility_types || '')
    .split(',')
    .map(t => t.trim());
  if (!allowed.includes(facility.facility_type)) {
    throw new ApiError(400, 'Selected scheme is not available at this facility');
  }

  const created = await beneficiaryModel.create({
    ...req.body,
    age: Number(req.body.age),
    created_by: req.user.id,
  });

  return success(res, {
    status: 201,
    message: 'Beneficiary created successfully',
    data: created,
  });
});

/* -------------------------------------------------------------------------- */
/*  LIST                                                                       */
/* -------------------------------------------------------------------------- */

const list = asyncHandler(async (req, res) => {
  const {
    page,
    limit,
    search,
    status,
    schemeId,
    facilityId,
    dateFrom,
    dateTo,
  } = req.query;

  // Optional status filter must be a known value.
  if (status && !AUTH_STATUSES.includes(status)) {
    throw new ApiError(400, 'Invalid status filter');
  }

  // Block users get a wider view; for non-block roles, lock the list to
  // the facility they are assigned to so they cannot see siblings.
  const facilityFilter =
    facilityId ||
    (req.user.role !== 'block' ? req.user.facilityId : undefined);

  const result = await beneficiaryModel.list({
    page,
    limit,
    search,
    status,
    schemeId,
    facilityId: facilityFilter,
    dateFrom,
    dateTo,
  });

  return success(res, {
    message: 'Beneficiaries fetched successfully',
    data: result.items,
    meta: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
      hasNext: result.page < result.totalPages,
      hasPrev: result.page > 1,
    },
  });
});

/* -------------------------------------------------------------------------- */
/*  READ / UPDATE / DELETE                                                     */
/* -------------------------------------------------------------------------- */

const getById = asyncHandler(async (req, res) => {
  const row = await beneficiaryModel.findById(req.params.id);
  if (!row) throw new ApiError(404, 'Beneficiary not found');
  return success(res, {message: 'OK', data: row});
});

const update = asyncHandler(async (req, res) => {
  const existing = await beneficiaryModel.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Beneficiary not found');

  if (existing.auth_status === 'SUBMITTED') {
    throw new ApiError(409, 'Submitted beneficiaries cannot be edited');
  }

  const patch = {...req.body};
  if (patch.age !== undefined) patch.age = Number(patch.age);

  const {errors, isValid} = validate(patch, {
    beneficiary_name:    {type: 'name'},
    age:                 {type: 'age'},
    father_husband_name: {type: 'name'},
    samagra_id:          {type: 'samagra_id'},
    mobile:              {type: 'mobile'},
    doctor_name:         {type: 'name'},
    procedure_date:      {type: 'date'},
    follow_up_date:      {type: 'date'},
    claim_id:            {type: 'claim_id'},
    auth_status:         {enum: AUTH_STATUSES},
  });
  if (!isValid) throw new ApiError(422, 'Validation failed', errors);

  const updated = await beneficiaryModel.update(req.params.id, patch);
  return success(res, {message: 'Beneficiary updated successfully', data: updated});
});

const remove = asyncHandler(async (req, res) => {
  const existing = await beneficiaryModel.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Beneficiary not found');

  const ok = await beneficiaryModel.remove(req.params.id);
  if (!ok) throw new ApiError(500, 'Failed to delete beneficiary');
  return success(res, {message: 'Beneficiary deleted successfully'});
});

/* -------------------------------------------------------------------------- */
/*  FACE AUTH                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * POST /api/beneficiaries/face-auth
 *
 * Multipart form:
 *   - field "image"          (file, required) — selfie / face crop
 *   - field "beneficiary_id" (required)       — target row id
 *   - field "auth_status"    (required)       — AUTH_SUCCESS | AUTH_FAILED | SUBMITTED
 *
 * Stores the uploaded image path on the beneficiary row and updates
 * auth_status accordingly. Mock “face match” logic lives client-side;
 * the backend just records the outcome + image path.
 */
const faceAuth = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Face image is required');

  const beneficiaryId = req.body.beneficiary_id;
  const authStatus = req.body.auth_status || 'AUTH_SUCCESS';

  if (!beneficiaryId) {
    throw new ApiError(400, 'beneficiary_id is required');
  }
  if (!AUTH_STATUSES.includes(authStatus)) {
    throw new ApiError(400, 'Invalid auth_status');
  }

  const existing = await beneficiaryModel.findById(beneficiaryId);
  if (!existing) throw new ApiError(404, 'Beneficiary not found');

  // Relative path that the mobile app can fetch via /uploads/...
  const relativePath = req.file.path
    .split(`${require('path').sep}uploads${require('path').sep}`)
    .pop();
  const publicPath = `/uploads/${relativePath}`;

  const updated = await beneficiaryModel.updateAuth(beneficiaryId, {
    auth_status: authStatus,
    face_auth_image: publicPath,
  });

  return success(res, {
    message: 'Face authentication recorded',
    data: updated,
  });
});

module.exports = {create, list, getById, update, remove, faceAuth};
