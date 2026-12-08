import express, { Response, Router } from 'express';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest, can } from '../middlewares/auth.middleware.js';
import { uploadLimit } from '../middlewares/rateLimit.middleware.js';
import { FILE_PURPOSES } from '../models/storedFile.model.js';
import { MAX_FILE_BYTES, openFile, storeFile } from '../services/file.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError, route } from '../utils/httpError.js';

const router = Router();
router.use(authenticate);

// The file itself is the body: POST /files?purpose=REQUEST
router.post(
  '/',
  uploadLimit,
  express.raw({ type: () => true, limit: MAX_FILE_BYTES }),
  route(async (req: AuthenticatedRequest, res: Response) => {
    const purpose = z.enum(FILE_PURPOSES).parse(req.query.purpose);
    if (purpose === 'CATEGORY' && !can(req.user, 'catalog.manage')) throw new HttpError(403, 'Your role does not include this');
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'The file is empty');
    const file = await storeFile(req.user!.id, purpose, req.body);
    return ApiResponse.success(res, 'File saved', { id: file._id, contentType: file.contentType, size: file.size }, 201);
  })
);

router.get(
  '/:id',
  route(async (req: AuthenticatedRequest, res: Response) => {
    const file = await openFile(req.params.id, req.user!);
    const isIdentity = file.purpose === 'IDENTITY';
    res.set({
      'Content-Type': file.contentType,
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': isIdentity ? 'no-store' : 'private, max-age=86400',
    });
    res.send(file.data);
  })
);

export default router;
