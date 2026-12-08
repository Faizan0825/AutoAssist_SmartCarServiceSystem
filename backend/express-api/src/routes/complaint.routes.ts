import { Router } from 'express';
import { ComplaintController } from '../controllers/complaint.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.post('/', ComplaintController.createComplaint);
router.get('/my', ComplaintController.getMyComplaints);
router.get('/', authorize(['ADMIN']), ComplaintController.listAllComplaints);
router.patch('/:id', authorize(['ADMIN']), ComplaintController.updateComplaintStatus);

export default router;
