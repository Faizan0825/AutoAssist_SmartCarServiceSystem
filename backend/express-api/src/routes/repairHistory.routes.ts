import { Router } from 'express';
import { RepairHistoryController } from '../controllers/repairHistory.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

router.use(authenticate);

// Get my repair history (role-aware)
router.get('/', RepairHistoryController.getMyRepairHistory);

// MECHANIC or ADMIN: create repair record
router.post('/', authorize(['MECHANIC', 'ADMIN']), RepairHistoryController.createRepairRecord);

// Get repair history for a specific vehicle
router.get('/vehicle/:vehicleId', RepairHistoryController.getVehicleHistory);

export default router;
