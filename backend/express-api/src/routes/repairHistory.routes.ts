import { Router } from 'express';
import { RepairHistoryController } from '../controllers/repairHistory.controller.js';

const router = Router();

// Records are created by the API when a repair is finished, so they always match a real job
router.get('/', RepairHistoryController.getMyRepairHistory);
router.get('/vehicle/:vehicleId', RepairHistoryController.getVehicleHistory);

export default router;
