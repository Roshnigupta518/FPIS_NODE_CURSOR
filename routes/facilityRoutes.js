/**
 * Facility routes.
 *
 * Mounted at /api/facilities from app.js.
 */

'use strict';

const express = require('express');

const facilityController = require('../controllers/facilityController');
const {protect} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', facilityController.list);
router.get('/:id', facilityController.getById);

module.exports = router;
