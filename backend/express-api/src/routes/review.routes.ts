import { Router } from 'express';
import { ReviewController } from '../controllers/review.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

// Public: get mechanic reviews
router.get('/mechanic/:mechanicId', ReviewController.getMechanicReviews);

// CUSTOMER only: submit a review
router.post('/', authenticate, authorize(['CUSTOMER']), ReviewController.submitReview);

export default router;
