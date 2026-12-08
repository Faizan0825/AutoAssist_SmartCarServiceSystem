import { Router } from 'express';
import { SparePartsController } from '../controllers/spareParts.controller.js';
import { authenticate as signedIn, limitStaff, requirePermission } from '../middlewares/auth.middleware.js';

const router = Router();
const authenticate = [signedIn, limitStaff];

// Protected specific routes (must be before /:id)
router.get('/my/listings', authenticate, SparePartsController.getMyListings);
router.get('/orders/all', authenticate, requirePermission('requests.read'), SparePartsController.getAllOrders);
router.get('/orders/my', authenticate, SparePartsController.getMyOrders);
router.get('/orders/:orderId', authenticate, SparePartsController.getOrderById);
router.patch('/orders/:orderId/status', authenticate, SparePartsController.updateOrderStatus);

// Public routes (no auth required)
router.get('/', SparePartsController.listParts);
router.get('/:id', SparePartsController.getPartById);

// Protected routes
router.post('/', authenticate, SparePartsController.createListing);
router.post('/:id/purchase', authenticate, SparePartsController.purchasePart);
router.patch('/:id', authenticate, SparePartsController.updateListing);
router.delete('/:id', authenticate, SparePartsController.deleteListing);

export default router;
