import { Router } from 'express';
import { ServiceRequestController } from '../controllers/serviceRequest.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

// Nearby approved & available mechanics (with expanding radius)
router.get('/nearby', ServiceRequestController.getNearbyMechanics);

// List requests (role-aware)
router.get('/', ServiceRequestController.listRequests);

// Create a new service request (CUSTOMER only)
router.post('/', authorize(['CUSTOMER']), ServiceRequestController.createRequest);

// Get a single request by ID
router.get('/:id', ServiceRequestController.getRequest);

// CUSTOMER: raise the offered price and re-open the bidding window
router.patch('/:id/offer', authorize(['CUSTOMER']), ServiceRequestController.updateOffer);

// Cancel a request
router.patch('/:id/cancel', ServiceRequestController.cancelRequest);

// Update request status (MECHANIC or ADMIN)
router.patch('/:id/status', authorize(['MECHANIC', 'ADMIN']), ServiceRequestController.updateRequestStatus);

// Mechanic directly accepts an open/bidding request
router.post('/:id/accept', authorize(['MECHANIC']), ServiceRequestController.acceptRequestByMechanic);

export default router;
