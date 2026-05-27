/**
 * Beneficiary routes.
 *
 * Mounted at /api/beneficiaries from app.js.
 *
 *   POST   /api/beneficiaries
 *   GET    /api/beneficiaries
 *   POST   /api/beneficiaries/face-auth   (multipart/form-data, field "image")
 *   GET    /api/beneficiaries/:id
 *   PUT    /api/beneficiaries/:id
 *   DELETE /api/beneficiaries/:id
 */

'use strict';

const express = require('express');

const beneficiaryController = require('../controllers/beneficiaryController');
const {protect} = require('../middleware/authMiddleware');
const {faceUpload} = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

// IMPORTANT: declare /face-auth BEFORE /:id so it isn't shadowed.
router.post(
  '/face-auth',
  faceUpload.single('image'),
  beneficiaryController.faceAuth,
);

router
  .route('/')
  .post(beneficiaryController.create)
  .get(beneficiaryController.list);

router
  .route('/:id')
  .get(beneficiaryController.getById)
  .put(beneficiaryController.update)
  .delete(beneficiaryController.remove);

module.exports = router;
