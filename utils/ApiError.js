/**
 * Typed error used throughout the app.
 *
 * Controllers `throw new ApiError(400, 'bad input', errors)` and the
 * centralized error middleware turns it into a proper JSON response.
 */

'use strict';

class ApiError extends Error {
  constructor(statusCode = 500, message = 'Internal Server Error', errors) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    if (errors) this.errors = errors;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

module.exports = ApiError;
