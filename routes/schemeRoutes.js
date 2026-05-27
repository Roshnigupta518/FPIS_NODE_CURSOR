/**
 * Scheme routes.
 *
 * Mounted at /api/schemes from app.js.
 *
 *   GET /api/schemes
 *   GET /api/schemes/:facilityType
 */

'use strict';

const express = require('express');

const schemeController = require('../controllers/schemeController');
const {protect} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', schemeController.listAll);
router.get('/:facilityType', schemeController.listByFacilityType);

module.exports = router;
