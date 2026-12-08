import { Router } from 'express';
import { z } from 'zod';
import { BidController as C, counterSchema, editBidSchema, submitBidSchema } from '../controllers/bid.controller.js';
import { authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { objectId } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';

const router = Router();
const customer = authorize(['CUSTOMER']);
const mechanic = authorize(['MECHANIC']);

router.get('/my', mechanic, route(C.getMyBids));
router.get('/request/:requestId', route(C.listBidsForRequest));

router.post('/', mechanic, validate(submitBidSchema), route(C.submitBid));
router.patch('/:bidId', mechanic, validate(editBidSchema), route(C.editBid));
router.post('/:bidId/withdraw', mechanic, route(C.withdrawBid));
router.post(
  '/:bidId/counter/answer',
  mechanic,
  validate(z.object({ accept: z.boolean(), amount: z.number().int() })),
  route(C.answerCounter)
);

router.post(
  '/accept',
  customer,
  validate(z.object({ bidId: objectId, expectedTotal: z.number().int().optional() })),
  route(C.acceptBid)
);
router.post('/:bidId/counter', customer, validate(counterSchema), route(C.counterOffer));
router.patch('/:bidId/reject', customer, route(C.rejectBid));

export default router;
