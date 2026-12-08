import { Router } from 'express';
import { ChatController } from '../controllers/chat.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/conversations', ChatController.getMyConversations);
router.get('/:conversationId', ChatController.getMessages);
router.post('/', ChatController.sendMessage);

export default router;
