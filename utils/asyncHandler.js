/**
 * Wraps async route handlers so thrown / rejected errors are forwarded
 * to Express' error middleware instead of crashing the process.
 *
 *   router.get('/x', asyncHandler(async (req, res) => { ... }));
 */

'use strict';

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
