import { Router } from 'express';
import { z } from 'zod';
import { messageLimit } from '../middlewares/rateLimit.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { route } from '../utils/httpError.js';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { askAssistant } from '../services/assistant.service.js';

const router = Router();

router.post(
  '/',
  messageLimit,
  validate(
    z.object({
      messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(1500) })).min(1).max(20),
      page: z.string().max(80).optional(),
    })
  ),
  route(async (req: AuthenticatedRequest, res) => {
    if (req.body.messages[req.body.messages.length - 1].role !== 'user') {
      return ApiResponse.error(res, 'The last message must be from the user', 400);
    }
    const reply = await askAssistant(req.user!, req.body.messages, req.body.page);
    return ApiResponse.success(res, 'OK', { reply });
  })
);

export default router;
