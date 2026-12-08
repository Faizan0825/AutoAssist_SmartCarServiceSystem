import { Router } from 'express';
import { z } from 'zod';
import { ServiceController } from '../controllers/service.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';

const router = Router();

const createBookingSchema = z.object({
  vehicleId: z.string(),
  serviceType: z.enum([
    'ROUTINE_MAINTENANCE',
    'OIL_CHANGE',
    'BRAKE_SERVICE',
    'ENGINE_DIAGNOSTIC',
    'BATTERY_REPLACEMENT',
    'EMERGENCY_ROADSIDE_ASSISTANCE',
  ]),
  scheduledDate: z.string(),
  notes: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'AWAITING_PARTS', 'COMPLETED', 'CANCELLED']),
  currentStage: z.string().optional(),
});

router.use(authenticate);

router.get('/', ServiceController.getBookings);
router.get('/availability', ServiceController.checkAvailability);
router.post('/', validate(createBookingSchema), ServiceController.createBooking);
router.get('/:id', ServiceController.getBookingById);
router.patch('/:id/cancel', ServiceController.cancelBooking);
router.patch('/:id/status', authorize(['MECHANIC', 'ADMIN']), validate(updateStatusSchema), ServiceController.updateStatus);

export default router;
