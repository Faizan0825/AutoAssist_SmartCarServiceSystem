import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { VehicleModel } from '../models/vehicle.model.js';

export class VehicleController {
  static async getVehicles(req: AuthenticatedRequest, res: Response) {
    try {
      const list = await VehicleModel.find({
        userId: new mongoose.Types.ObjectId(req.user!.id),
      }).sort({ createdAt: -1 });

      return ApiResponse.success(res, 'Fetched user vehicles', list);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async addVehicle(req: AuthenticatedRequest, res: Response) {
    try {
      const newVehicle = await VehicleModel.create({
        userId: new mongoose.Types.ObjectId(req.user!.id),
        ...req.body,
      });

      return ApiResponse.success(res, 'Vehicle registered successfully', newVehicle, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
