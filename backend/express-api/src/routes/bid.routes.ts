import { Router } from 'express';
import { BidController } from '../controllers/bid.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

// MECHANIC: submit a bid
router.post('/', authorize(['MECHANIC']), BidController.submitBid);

// MECHANIC: view my bids
router.get('/my', BidController.getMyBids);

// Get all bids for a request
router.get('/request/:requestId', BidController.listBidsForRequest);

// CUSTOMER: accept a bid atomically
router.post('/accept', authorize(['CUSTOMER']), BidController.acceptBid);

// CUSTOMER: reject a specific bid
router.patch('/:bidId/reject', authorize(['CUSTOMER', 'ADMIN']), BidController.rejectBid);

export default router;
