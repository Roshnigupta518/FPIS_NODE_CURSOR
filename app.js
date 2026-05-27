/**
 * Express application factory.
 *
 * server.js requires this module, starts the HTTP listener, and pings
 * the database. Keeping the app pure (no listen() call) makes it easy
 * to mount in tests.
 */

'use strict';

const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes = require('./routes/authRoutes');
const facilityRoutes = require('./routes/facilityRoutes');
const schemeRoutes = require('./routes/schemeRoutes');
const beneficiaryRoutes = require('./routes/beneficiaryRoutes');

const {notFound, errorHandler} = require('./middleware/errorMiddleware');
const {success} = require('./utils/ApiResponse');

const app = express();

/* -------------------------------------------------------------------------- */
/*  Core middleware                                                            */
/* -------------------------------------------------------------------------- */

const corsOrigin = process.env.CORS_ORIGIN || '*';
app.use(
  cors({
    origin: corsOrigin === '*' ? true : corsOrigin.split(',').map(s => s.trim()),
    credentials: true,
  }),
);

app.use(express.json({limit: '2mb'}));
app.use(express.urlencoded({extended: true, limit: '2mb'}));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

/* -------------------------------------------------------------------------- */
/*  Static assets (uploaded face-auth images)                                  */
/* -------------------------------------------------------------------------- */

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
app.use('/uploads', express.static(UPLOAD_DIR));

/* -------------------------------------------------------------------------- */
/*  Health check                                                               */
/* -------------------------------------------------------------------------- */

app.get('/api/health', (_req, res) =>
  success(res, {
    message: 'Family Welfare API is healthy',
    data: {
      env: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
    },
  }),
);

/* -------------------------------------------------------------------------- */
/*  Routes                                                                     */
/* -------------------------------------------------------------------------- */

app.use('/api/auth', authRoutes);
app.use('/api/facilities', facilityRoutes);
app.use('/api/schemes', schemeRoutes);
app.use('/api/beneficiaries', beneficiaryRoutes);

/* -------------------------------------------------------------------------- */
/*  Error handlers (must be last)                                              */
/* -------------------------------------------------------------------------- */

app.use(notFound);
app.use(errorHandler);

module.exports = app;
