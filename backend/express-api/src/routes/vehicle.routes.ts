import { Router } from 'express';
import { z } from 'zod';
import { VehicleController } from '../controllers/vehicle.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';

const router = Router();

const addVehicleSchema = z.object({
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1950).max(2030),
  licensePlate: z.string().min(2),
  vin: z.string().optional(),
  mileage: z.number().nonnegative(),
  fuelType: z.enum(['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID']),
});

const updateVehicleSchema = z.object({
  make: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  year: z.number().int().min(1950).max(2030).optional(),
  licensePlate: z.string().min(2).optional(),
  vin: z.string().optional(),
  mileage: z.number().nonnegative().optional(),
  fuelType: z.enum(['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID']).optional(),
});

router.use(authenticate);

router.get('/', VehicleController.getVehicles);
router.post('/', validate(addVehicleSchema), VehicleController.addVehicle);
router.get('/:id', VehicleController.getVehicleById);
router.patch('/:id', validate(updateVehicleSchema), VehicleController.updateVehicle);
router.delete('/:id', VehicleController.deleteVehicle);

export default router;
