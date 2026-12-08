import { Router } from 'express';
import { NotificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/', NotificationController.listMyNotifications);
router.patch('/read-all', NotificationController.markRead);

export default router;
