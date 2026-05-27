/**
 * Standard response envelopes used by every controller.
 *
 * Success → { success: true, message, data, meta? }
 * Error   → { success: false, message, errors? }
 */

'use strict';

const success = (res, {message = 'OK', data = null, meta, status = 200}) =>
  res.status(status).json({
    success: true,
    message,
    ...(data !== undefined ? {data} : {}),
    ...(meta ? {meta} : {}),
  });

const error = (res, {message = 'Something went wrong', errors, status = 500}) =>
  res.status(status).json({
    success: false,
    message,
    ...(errors ? {errors} : {}),
  });

module.exports = {success, error};
