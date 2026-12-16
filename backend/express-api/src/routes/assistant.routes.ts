import { Router } from 'express';
import { z } from 'zod';
import { messageLimit } from '../middlewares/rateLimit.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { route } from '../utils/httpError.js';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { askAssistant } from '../services/assistant.service.js';
import { diagnosePhoto } from '../services/photoDiagnosis.service.js';

const router = Router();

router.post(
  '/',
  messageLimit,
  validate(
    z.object({
      // Answers can be longer than questions; a long answer must not block the next question
      messages: z
        .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(6000) }))
        .min(1)
        .max(20)
        .refine((list) => list.every((m) => m.role !== 'user' || m.content.length <= 1500), 'A question can be at most 1500 characters'),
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

// The customer's photo of a problem: what it may be, whether the car can be driven, which repair to book
router.post(
  '/photo',
  messageLimit,
  validate(
    z.object({
      fileId: z.string().length(24),
      language: z.enum(['en', 'ur', 'roman']).default('en'),
      note: z.string().trim().max(500).optional(),
    })
  ),
  route(async (req: AuthenticatedRequest, res) => {
    const diagnosis = await diagnosePhoto(req.user!.id, req.body.fileId, req.body.language, req.body.note);
    return ApiResponse.success(res, 'Photo checked', diagnosis);
  })
);

export default router;
