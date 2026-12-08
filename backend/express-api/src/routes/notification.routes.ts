import { Router } from 'express';
import { NotificationController as C } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { route } from '../utils/httpError.js';

const router = Router();
router.use(authenticate);
router.get('/', route(C.listMyNotifications));
router.get('/unread-count', route(C.unreadCount));
router.patch('/read-all', route(C.markRead));
router.patch('/:id/read', route(C.markRead));

export default router;
