import { Router } from 'express';
import { z } from 'zod';
import { ReviewController as C } from '../controllers/review.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { objectId } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';

const router = Router();
const stars = z.number().int().min(1, 'Choose one to five stars').max(5);

router.get('/mechanic/:mechanicId', route(C.getMechanicReviews));
router.post(
  '/',
  authenticate,
  authorize(['CUSTOMER']),
  validate(
    z.object({
      requestId: objectId,
      rating: stars,
      comment: z.string().trim().max(1000).optional(),
      punctuality: stars.optional(),
      professionalism: stars.optional(),
      pricing: stars.optional(),
      quality: stars.optional(),
    })
  ),
  route(C.submitReview)
);
router.post(
  '/:id/report',
  authenticate,
  authorize(['MECHANIC']),
  validate(z.object({ reason: z.string().trim().min(5, 'Please say what is wrong with the review').max(500) })),
  route(C.reportReview)
);

export default router;
