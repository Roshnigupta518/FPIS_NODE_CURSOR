/**
 * Facility controller.
 *
 * GET /api/facilities          — facilities matching the caller's role
 *                                (use ?all=1 to bypass role filter)
 * GET /api/facilities/:id      — single facility
 */

'use strict';

const facilityModel = require('../models/facilityModel');
const ApiError = require('../utils/ApiError');
const {success} = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');

const list = asyncHandler(async (req, res) => {
  const all = req.query.all === '1' || req.query.all === 'true';
  const items = all
    ? await facilityModel.findAll()
    : await facilityModel.findForRole(req.user.role);

  // For district / medical we always preselect — flag the first row so
  // the React Native app can render it as already-selected.
  const preselect = req.user.role === 'district' || req.user.role === 'medical';
  const data = items.map((f, idx) => ({
    ...f,
    preselected: preselect && idx === 0,
  }));

  return success(res, {
    message: 'Facilities fetched successfully',
    data,
    meta: {role: req.user.role, count: data.length, preselect},
  });
});

const getById = asyncHandler(async (req, res) => {
  const facility = await facilityModel.findById(req.params.id);
  if (!facility) throw new ApiError(404, 'Facility not found');
  return success(res, {message: 'OK', data: facility});
});

module.exports = {list, getById};
