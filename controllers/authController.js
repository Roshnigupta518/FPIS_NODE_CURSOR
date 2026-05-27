/**
 * Auth controller.
 *
 * POST /api/auth/login
 * POST /api/auth/register   (optional convenience for seeding new users)
 * GET  /api/auth/me         (returns the active user via JWT)
 */

'use strict';

const bcrypt = require('bcryptjs');

const userModel = require('../models/userModel');
const facilityModel = require('../models/facilityModel');
const ApiError = require('../utils/ApiError');
const {success} = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const {signToken} = require('../utils/jwt');

const buildUserPayload = (user, facility) => ({
  id: user.id,
  name: user.name,
  mobile: user.mobile,
  role: user.role,
  facility: facility
    ? {
        id: facility.id,
        name: facility.facility_name,
        type: facility.facility_type,
        district: facility.district_name,
      }
    : null,
});

/**
 * POST /api/auth/login
 * body: { mobile, password }
 */
const login = asyncHandler(async (req, res) => {
  const {mobile, password} = req.body;

  const user = await userModel.findByMobile(mobile);
  if (!user) throw new ApiError(401, 'Invalid credentials');

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) throw new ApiError(401, 'Invalid credentials');

  const facility = user.facility_id
    ? await facilityModel.findById(user.facility_id)
    : null;

  const token = signToken({
    id: user.id,
    role: user.role,
    facilityId: user.facility_id,
  });

  return success(res, {
    message: 'Login successful',
    data: {
      token,
      user: buildUserPayload(user, facility),
    },
  });
});

/**
 * POST /api/auth/register  (admin/seed convenience)
 * body: { name, mobile, password, role, facility_id? }
 */
const register = asyncHandler(async (req, res) => {
  const {name, mobile, password, role, facility_id} = req.body;

  const exists = await userModel.findByMobile(mobile);
  if (exists) throw new ApiError(409, 'Mobile already registered');

  const hash = await bcrypt.hash(password, 10);
  const user = await userModel.create({
    name,
    mobile,
    passwordHash: hash,
    role,
    facilityId: facility_id || null,
  });

  const facility = user.facility_id
    ? await facilityModel.findById(user.facility_id)
    : null;

  return success(res, {
    status: 201,
    message: 'User registered',
    data: {user: buildUserPayload(user, facility)},
  });
});

/**
 * GET /api/auth/me  — returns the active user
 */
const me = asyncHandler(async (req, res) => {
  const user = await userModel.findById(req.user.id);
  if (!user) throw new ApiError(404, 'User not found');
  const facility = user.facility_id
    ? await facilityModel.findById(user.facility_id)
    : null;
  return success(res, {
    message: 'OK',
    data: {user: buildUserPayload(user, facility)},
  });
});

module.exports = {login, register, me};
