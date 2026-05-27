/**
 * Auth routes.
 *
 * Mounted at /api/auth from app.js.
 */

'use strict';

const express = require('express');

const authController = require('../controllers/authController');
const {protect} = require('../middleware/authMiddleware');
const {validateBody} = require('../middleware/validateMiddleware');

const router = express.Router();

router.post(
  '/login',
  validateBody({
    mobile:   {required: true, type: 'mobile'},
    password: {required: true, type: 'password'},
  }),
  authController.login,
);

router.post(
  '/register',
  validateBody({
    name:        {required: true, type: 'name'},
    mobile:      {required: true, type: 'mobile'},
    password:    {required: true, type: 'password'},
    role:        {required: true, enum: ['block', 'district', 'medical']},
    facility_id: {required: false, type: 'number'},
  }),
  authController.register,
);

router.get('/me', protect, authController.me);

module.exports = router;
