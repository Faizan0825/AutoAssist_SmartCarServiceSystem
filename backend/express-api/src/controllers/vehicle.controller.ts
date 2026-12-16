import mongoose from 'mongoose';
import { Response } from 'express';
import { AuthenticatedRequest, can } from '../middlewares/auth.middleware.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { carHealth } from '../services/carHealth.service.js';
import { assertOwnFiles } from '../services/file.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';

const present = { isDeleted: { $ne: true } };

async function ownVehicle(req: AuthenticatedRequest) {
  const vehicle = await VehicleModel.findOne({ _id: req.params.id, userId: req.user!.id, ...present });
  if (!vehicle) throw new HttpError(404, 'This car is not in your garage');
  return vehicle;
}

async function assertPlateFree(userId: string, licensePlate?: string, exceptId?: mongoose.Types.ObjectId | string) {
  if (!licensePlate) return;
  if (await VehicleModel.exists({ userId, licensePlate, _id: { $ne: exceptId }, ...present })) {
    throw new HttpError(409, 'A car with this registration number is already in your garage');
  }
}

const makeDefault = (userId: string, vehicleId: mongoose.Types.ObjectId | string) =>
  Promise.all([
    VehicleModel.updateMany({ userId, _id: { $ne: vehicleId }, isDefault: true }, { isDefault: false }),
    VehicleModel.updateOne({ _id: vehicleId }, { isDefault: true }),
  ]);

export class VehicleController {
  static async getVehicles(req: AuthenticatedRequest, res: Response) {
    const list = await VehicleModel.find({ userId: req.user!.id, ...present }).sort({ isDefault: -1, createdAt: -1 });
    return ApiResponse.success(res, 'Your cars', list);
  }

  static async getVehicleById(req: AuthenticatedRequest, res: Response) {
    const vehicle = can(req.user, 'requests.read') ? await VehicleModel.findById(req.params.id) : await ownVehicle(req);
    if (!vehicle) throw new HttpError(404, 'Car not found');
    return ApiResponse.success(res, 'Car', vehicle);
  }

  static async addVehicle(req: AuthenticatedRequest, res: Response) {
    const userId = req.user!.id;
    await assertPlateFree(userId, req.body.licensePlate);
    if (req.body.photoId) await assertOwnFiles([req.body.photoId], userId, 'VEHICLE');
    const isFirst = !(await VehicleModel.exists({ userId, ...present }));
    const vehicle = await VehicleModel.create({ ...req.body, userId, isDefault: false });
    if (isFirst || req.body.isDefault) {
      await makeDefault(userId, vehicle._id);
      vehicle.isDefault = true;
    }
    return ApiResponse.success(res, 'Car added', vehicle, 201);
  }

  static async updateVehicle(req: AuthenticatedRequest, res: Response) {
    const vehicle = await ownVehicle(req);
    const { isDefault, photoId, ...data } = req.body;
    await assertPlateFree(req.user!.id, data.licensePlate, vehicle._id);
    if (photoId) await assertOwnFiles([photoId], req.user!.id, 'VEHICLE');
    vehicle.set({ ...data, ...(photoId !== undefined && { photoId: photoId ?? undefined }) });
    await vehicle.save();
    if (isDefault) {
      await makeDefault(req.user!.id, vehicle._id);
      vehicle.isDefault = true;
    }
    return ApiResponse.success(res, 'Car saved', vehicle);
  }

  /** The car's health score and its regular services: done, due soon, overdue or not known yet. */
  static async health(req: AuthenticatedRequest, res: Response) {
    const vehicle = await ownVehicle(req);
    return ApiResponse.success(res, 'Car health', await carHealth(vehicle));
  }

  /** The owner notes a service done elsewhere, or corrects the date of one. A higher reading also updates the mileage. */
  static async logMaintenance(req: AuthenticatedRequest, res: Response) {
    const vehicle = await ownVehicle(req);
    const { item, doneAt, mileage } = req.body as { item: string; doneAt: Date; mileage?: number };
    if (doneAt.getTime() > Date.now() + 60_000) throw new HttpError(400, 'The date cannot be in the future');
    vehicle.maintenanceLog = [...vehicle.maintenanceLog.filter((entry) => entry.item !== item), { item, doneAt, mileage }];
    if (mileage && mileage > vehicle.mileage) vehicle.mileage = mileage;
    await vehicle.save();
    return ApiResponse.success(res, 'Saved', await carHealth(vehicle));
  }

  static async deleteVehicle(req: AuthenticatedRequest, res: Response) {
    const vehicle = await ownVehicle(req);
    const inUse = await ServiceRequestModel.exists({
      vehicleId: vehicle._id,
      status: { $nin: ['CLOSED', 'CANCELLED', 'EXPIRED', 'REFUNDED'] },
    });
    if (inUse) throw new HttpError(409, 'This car has an open request or booking');
    // Earlier repairs and invoices still refer to this car, so it is hidden instead of deleted
    const wasDefault = vehicle.isDefault;
    vehicle.isDeleted = true;
    vehicle.isDefault = false;
    await vehicle.save();
    if (wasDefault) {
      const next = await VehicleModel.findOne({ userId: req.user!.id, ...present }).sort({ createdAt: -1 });
      if (next) await makeDefault(req.user!.id, next._id);
    }
    return ApiResponse.success(res, 'Car removed');
  }
}
