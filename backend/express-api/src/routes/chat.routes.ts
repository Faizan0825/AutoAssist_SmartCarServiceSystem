import { Router } from 'express';
import { z } from 'zod';
import { ChatController as C } from '../controllers/chat.controller.js';
import { authorize } from '../middlewares/auth.middleware.js';
import { messageLimit } from '../middlewares/rateLimit.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { coordinatesSchema, objectId } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';

const router = Router();
// Staff can't read private conversations; a person can attach a screenshot to a ticket instead
router.use(authorize(['CUSTOMER', 'MECHANIC']));

router.get('/conversations', route(C.getMyConversations));
router.get('/:conversationId', route(C.getMessages));
router.get('/:conversationId/info', route(C.getInfo));
router.post(
  '/',
  messageLimit,
  validate(
    z
      .object({
        conversationId: z.string().max(80),
        text: z.string().trim().max(2000).default(''),
        fileId: objectId.optional(),
        coordinates: coordinatesSchema.optional(),
      })
      .refine((data) => data.text || data.fileId || data.coordinates, 'Please write a message')
  ),
  route(C.sendMessage)
);

export default router;
