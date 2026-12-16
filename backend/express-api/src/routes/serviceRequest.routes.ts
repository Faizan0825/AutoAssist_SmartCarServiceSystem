import { Router } from 'express';
import { z } from 'zod';
import {
  createRequestSchema,
  editRequestSchema,
  money,
  offerSchema,
  ServiceRequestController as C,
} from '../controllers/serviceRequest.controller.js';
import { authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { coordinatesSchema, objectId } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';

const router = Router();
const customer = authorize(['CUSTOMER']);
const mechanic = authorize(['MECHANIC']);
const photos = z.array(objectId).max(6);

router.get('/', route(C.listRequests));
router.get('/nearby', route(C.getNearbyMechanics));
router.get('/price-guide', route(C.priceGuide));
router.get('/:id', route(C.getRequest));

// The customer's request
router.post('/', customer, validate(createRequestSchema), route(C.createRequest));
router.patch('/:id', customer, validate(editRequestSchema), route(C.editRequest));
router.patch('/:id/offer', customer, validate(offerSchema), route(C.updateOffer));
router.post('/:id/repost', customer, validate(offerSchema), route(C.repost));
router.post('/:id/decline', mechanic, route(C.declineRequest));
router.patch(
  '/:id/cancel',
  validate(z.object({ reason: z.string().trim().min(3, 'Please give a reason').max(500).optional() })),
  route(C.cancelRequest)
);

// The booked job
router.patch(
  '/:id/status',
  mechanic,
  validate(
    z.object({
      status: z.enum(['CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS', 'COMPLETED']),
      startCode: z.string().max(10).optional(),
      confirmedFault: z.string().trim().max(500).optional(),
    })
  ),
  route(C.updateRequestStatus)
);
router.patch('/:id/location', mechanic, validate(z.object({ coordinates: coordinatesSchema })), route(C.updateLocation));
router.post(
  '/:id/photos',
  mechanic,
  validate(z.object({ kind: z.enum(['BEFORE', 'AFTER']), fileIds: photos.min(1) })),
  route(C.addPhotos)
);
router.post('/:id/start-code', customer, route(C.renewStartCode));
router.post(
  '/:id/revisions',
  mechanic,
  validate(
    z
      .object({
        laborCost: money.min(0).default(0),
        partsCost: money.min(0).default(0),
        reason: z.string().trim().min(5, 'Please explain why the extra cost is needed').max(1000),
        photoIds: photos.default([]),
      })
      .refine((data) => data.laborCost + data.partsCost > 0, 'Enter the extra labour or parts')
  ),
  route(C.askForExtra)
);
router.patch(
  '/:id/revisions/:revisionId',
  customer,
  validate(z.object({ approve: z.boolean() })),
  route(C.answerExtra)
);
router.delete('/:id/revisions/:revisionId', mechanic, route(C.withdrawExtra));
router.post(
  '/:id/dispute',
  authorize(['CUSTOMER', 'MECHANIC']),
  validate(
    z.object({
      category: z.enum(['SERVICE_QUALITY', 'PRICING', 'BEHAVIOR', 'OTHER']).default('OTHER'),
      description: z.string().trim().min(10, 'Please describe the problem in a few words').max(2000),
      evidenceIds: photos.default([]),
    })
  ),
  route(C.openDispute)
);
// Warranty: the same fault came back after a paid repair
router.post(
  '/:id/warranty',
  customer,
  validate(
    z.object({
      description: z.string().trim().min(10, 'Please describe what came back in a few words').max(2000),
      photoIds: photos.default([]),
    })
  ),
  route(C.claimWarranty)
);
router.patch(
  '/:id/warranty',
  authorize(['MECHANIC', 'ADMIN']),
  validate(z.object({ status: z.enum(['FIXED', 'REJECTED']), note: z.string().trim().max(1000).optional() })),
  route(C.answerWarranty)
);
router.patch('/:id/showcase', mechanic, validate(z.object({ show: z.boolean() })), route(C.setShowcase));
router.post(
  '/:id/customer-feedback',
  mechanic,
  validate(z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() })),
  route(C.rateCustomer)
);

export default router;
