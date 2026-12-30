import { Router } from 'express';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { MAX_FILE_SIZE_BYTES, SUPPORTED_EXTENSIONS } from './schemas.js';
import { getImportStatus, handleParseImport } from './controller.js';

const router = Router();

const importUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    data: null,
    error: 'Too many product import uploads. Please wait a few minutes before uploading again.'
  }
});

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, os.tmpdir());
  },
  filename: (_req, file, cb) => {
    // Random UUID filename prevents path traversal or collisions
    const ext = path.extname(path.basename(file.originalname || '')).toLowerCase();
    const safeExt = SUPPORTED_EXTENSIONS.includes(ext) ? ext : '.bin';
    cb(null, `tb-import-${crypto.randomUUID()}${safeExt}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1
  }
});

function handleUploadMiddleware(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          data: null,
          error: `File exceeds the ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB size limit.`
        });
      }
      return res.status(400).json({
        data: null,
        error: err.message || 'Invalid file upload.'
      });
    }
    return next(err);
  });
}

router.get('/product-import/status', getImportStatus);
router.post('/product-import/parse', importUploadLimiter, handleUploadMiddleware, handleParseImport);

export default router;
