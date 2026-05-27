/**
 * Multer upload middleware for face-auth images.
 *
 * Stores files in ./uploads/face-auth with a collision-free name and
 * rejects anything that isn't an image up to MAX_UPLOAD_SIZE_MB.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const ApiError = require('../utils/ApiError');

const BASE_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
const FACE_DIR = path.join(BASE_DIR, 'face-auth');
const MAX_MB = Number(process.env.MAX_UPLOAD_SIZE_MB) || 5;

fs.mkdirSync(FACE_DIR, {recursive: true});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, FACE_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const stamp = Date.now();
    const rand = crypto.randomBytes(6).toString('hex');
    cb(null, `face_${stamp}_${rand}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (!/^image\/(jpe?g|png|webp)$/i.test(file.mimetype)) {
    return cb(new ApiError(400, 'Only JPG, PNG or WEBP images are allowed'));
  }
  cb(null, true);
};

const faceUpload = multer({
  storage,
  fileFilter,
  limits: {fileSize: MAX_MB * 1024 * 1024, files: 1},
});

module.exports = {faceUpload};
