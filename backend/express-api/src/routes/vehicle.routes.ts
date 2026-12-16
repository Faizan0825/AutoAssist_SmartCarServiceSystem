import { Router } from 'express';
import { z } from 'zod';
import { VehicleController as C } from '../controllers/vehicle.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { MAINTENANCE_ITEMS, MaintenanceItem } from '../services/carHealth.service.js';
import { route } from '../utils/httpError.js';

const router = Router();
const nextYear = new Date().getFullYear() + 1;

const fields = {
  make: z.string().trim().min(1, 'Enter the make of the car').max(40),
  model: z.string().trim().min(1, 'Enter the model of the car').max(60),
  year: z.coerce.number().int().min(1950, 'Enter the year of the car').max(nextYear, 'Enter the year of the car'),
  licensePlate: z.string().trim().min(2, 'Enter the registration number').max(20).transform((v) => v.toUpperCase()),
  mileage: z.coerce.number().min(0).max(5_000_000),
  fuelType: z.enum(['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID', 'CNG']),
};
const extras = {
  vin: z.string().trim().max(30).optional(),
  transmission: z.enum(['MANUAL', 'AUTOMATIC']).optional(),
  photoId: z.string().length(24).nullable().optional(),
  isDefault: z.boolean().optional(),
};

export const vehicleSchema = z.object({
  ...fields,
  ...extras,
  mileage: fields.mileage.default(0),
  fuelType: fields.fuelType.default('PETROL'),
});
const updateSchema = z.object(fields).partial().extend(extras);

router.get('/', route(C.getVehicles));
router.post('/', validate(vehicleSchema), route(C.addVehicle));
router.get('/:id', route(C.getVehicleById));
router.patch('/:id', validate(updateSchema), route(C.updateVehicle));
router.delete('/:id', route(C.deleteVehicle));
router.get('/:id/health', route(C.health));
router.post(
  '/:id/maintenance',
  validate(
    z.object({
      item: z.enum(MAINTENANCE_ITEMS as [MaintenanceItem, ...MaintenanceItem[]]),
      doneAt: z.coerce.date().min(new Date('1990-01-01'), 'Choose the date of the service'),
      mileage: z.coerce.number().int().min(0).max(5_000_000).optional(),
    })
  ),
  route(C.logMaintenance)
);

export default router;
