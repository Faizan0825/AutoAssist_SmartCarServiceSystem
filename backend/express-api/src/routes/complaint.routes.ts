import { Response, Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize, AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { codeLimit } from '../middlewares/rateLimit.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { ComplaintModel } from '../models/complaint.model.js';
import { nextNumber } from '../models/counter.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { assertOwnFiles } from '../services/file.service.js';
import { objectId } from '../services/profile.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError, route } from '../utils/httpError.js';

const router = Router();
router.use(authenticate, authorize(['CUSTOMER', 'MECHANIC']));

router.post(
  '/',
  codeLimit,
  validate(
    z.object({
      subject: z.string().trim().min(3, 'Enter a short title').max(150),
      category: z.enum(['SERVICE_QUALITY', 'PRICING', 'BEHAVIOR', 'ORDER_ISSUE', 'OTHER']).default('OTHER'),
      description: z.string().trim().min(5, 'Please describe the problem').max(2000),
      requestId: z.preprocess((value) => value || undefined, objectId.optional()),
      aboutUserId: objectId.optional(),
      evidenceIds: z.array(objectId).max(6).default([]),
    })
  ),
  route(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.id;
    const { requestId, evidenceIds } = req.body;
    await assertOwnFiles(evidenceIds, userId, 'COMPLAINT');
    if (requestId && !(await ServiceRequestModel.exists({ _id: requestId, $or: [{ customerId: userId }, { assignedMechanicId: userId }] }))) {
      // A report about a chat before booking has no booking to refer to
      if (!req.body.aboutUserId) throw new HttpError(404, 'Request not found');
    }
    const ticket = await ComplaintModel.create({
      ...req.body,
      userId,
      ticketNumber: await nextNumber('TKT'),
      activity: [{ byId: userId, action: 'OPENED', at: new Date() }],
    });
    return ApiResponse.success(res, 'We have received your message', ticket, 201);
  })
);

router.get(
  '/my',
  route(async (req: AuthenticatedRequest, res: Response) => {
    const tickets = await ComplaintModel.find({ userId: req.user!.id })
      // Notes between staff stay internal
      .select('-activity -assignedTo -priority')
      .populate('requestId', 'requestNumber serviceCategory status')
      .sort({ createdAt: -1 });
    return ApiResponse.success(res, 'Your tickets', tickets);
  })
);

export default router;
