/**
 * Request-body validator middleware.
 *
 * Usage:
 *   router.post('/x', validateBody({ name: {required:true, type:'name'} }), handler);
 */

'use strict';

const ApiError = require('../utils/ApiError');
const {validate} = require('../utils/validators');

const validateBody = rules => (req, _res, next) => {
  const {errors, isValid} = validate(req.body, rules);
  if (!isValid) return next(new ApiError(422, 'Validation failed', errors));
  next();
};

module.exports = {validateBody};
