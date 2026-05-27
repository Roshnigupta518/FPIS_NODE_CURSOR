/**
 * Scheme controller.
 *
 * GET /api/schemes                       — all schemes
 * GET /api/schemes/:facilityType         — schemes valid for that facility type
 */

'use strict';

const schemeModel = require('../models/schemeModel');
const ApiError = require('../utils/ApiError');
const {success} = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');

const VALID_TYPES = ['district', 'medical', 'civil', 'chc', 'ch', 'phc', 'subcenter'];

const listAll = asyncHandler(async (_req, res) => {
  const data = await schemeModel.findAll();
  return success(res, {message: 'Schemes fetched successfully', data});
});

const listByFacilityType = asyncHandler(async (req, res) => {
  const type = String(req.params.facilityType || '').toLowerCase();
  if (!VALID_TYPES.includes(type)) {
    throw new ApiError(400, 'Invalid facility type', {facilityType: 'ERR_INVALID_VALUE'});
  }
  const data = await schemeModel.findByFacilityType(type);
  return success(res, {
    message: 'Schemes fetched successfully',
    data,
    meta: {facilityType: type, count: data.length},
  });
});

module.exports = {listAll, listByFacilityType};
