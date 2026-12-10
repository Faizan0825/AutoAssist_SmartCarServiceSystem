import { Router } from 'express';
import {
  createPartSchema,
  orderStatusSchema,
  purchaseSchema,
  SparePartsController as C,
  updatePartSchema,
} from '../controllers/spareParts.controller.js';
import { authenticate as signedIn, limitStaff, requirePermission } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { route } from '../utils/httpError.js';

const router = Router();
const authenticate = [signedIn, limitStaff];

// Protected specific routes (must be before /:id)
router.get('/my/listings', authenticate, route(C.getMyListings));
router.get('/orders/all', authenticate, requirePermission('requests.read'), route(C.getAllOrders));
router.get('/orders/my', authenticate, route(C.getMyOrders));
router.get('/orders/:orderId', authenticate, route(C.getOrderById));
router.patch('/orders/:orderId/status', authenticate, validate(orderStatusSchema), route(C.updateOrderStatus));

// Public routes (no auth required)
router.get('/', route(C.listParts));
router.get('/:id', route(C.getPartById));
router.get('/:id/compare', route(C.comparePart));

// Protected routes
router.post('/', authenticate, validate(createPartSchema), route(C.createListing));
router.post('/:id/purchase', authenticate, validate(purchaseSchema), route(C.purchasePart));
router.patch('/:id', authenticate, validate(updatePartSchema), route(C.updateListing));
router.delete('/:id', authenticate, route(C.deleteListing));

export default router;
