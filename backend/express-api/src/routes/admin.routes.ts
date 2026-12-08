import { Router } from 'express';
import { AdminController } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate, authorize(['ADMIN']));

router.get('/users', AdminController.listUsers);
router.patch('/users/:id/approve', AdminController.toggleMechanicApproval);
router.get('/analytics', AdminController.getAnalytics);
router.get('/reviews', AdminController.listReviews);
router.delete('/reviews/:id', AdminController.deleteReview);
router.get('/logs', AdminController.listActivityLogs);
router.get('/reports', AdminController.getDetailedReports);

export default router;
