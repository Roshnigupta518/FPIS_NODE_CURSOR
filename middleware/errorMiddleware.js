/**
 * Centralized error handlers.
 *
 *  - notFound       : 404 for unmatched routes
 *  - errorHandler   : converts thrown errors into the standard
 *                     { success:false, message, errors? } envelope
 */

'use strict';

const multer = require('multer');

const ApiError = require('../utils/ApiError');
const {error: errorResponse} = require('../utils/ApiResponse');

const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors;

  // Multer-specific friendly messages.
  if (err instanceof multer.MulterError) {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') message = 'File is too large';
    else message = err.message;
  }

  // SQL Server duplicate-key / unique-constraint violations → 409.
  //   2601 — cannot insert duplicate key row in object with unique index
  //   2627 — violation of UNIQUE KEY constraint
  if (err && (err.number === 2601 || err.number === 2627)) {
    status = 409;
    message = 'Duplicate entry';
  }
  // Foreign-key / CHECK constraint violations → 400.
  //   547  — INSERT/UPDATE conflicted with a constraint (FK or CHECK)
  if (err && err.number === 547) {
    status = 400;
    message = 'Constraint violation';
  }

  if (process.env.NODE_ENV !== 'test') {
    // eslint-disable-next-line no-console
    console.error(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} → ${status} ${message}`,
    );
    if (status >= 500 && err.stack) console.error(err.stack);
  }

  return errorResponse(res, {status, message, errors});
};

module.exports = {notFound, errorHandler};
