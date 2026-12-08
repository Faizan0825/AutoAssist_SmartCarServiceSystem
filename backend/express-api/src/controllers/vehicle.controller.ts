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

  static async getVehicleById(req: AuthenticatedRequest, res: Response) {
    try {
      const vehicle = await VehicleModel.findById(req.params.id);
      if (!vehicle) return ApiResponse.error(res, 'Vehicle not found', 404);
      if (vehicle.userId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }
      return ApiResponse.success(res, 'Vehicle found', vehicle);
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

  static async updateVehicle(req: AuthenticatedRequest, res: Response) {
    try {
      const vehicle = await VehicleModel.findById(req.params.id);
      if (!vehicle) return ApiResponse.error(res, 'Vehicle not found', 404);
      if (vehicle.userId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      const allowedFields = ['make', 'model', 'year', 'licensePlate', 'vin', 'mileage', 'fuelType'];
      const updates: Record<string, any> = {};
      allowedFields.forEach((f) => {
        if (req.body[f] !== undefined) updates[f] = req.body[f];
      });

      const updated = await VehicleModel.findByIdAndUpdate(req.params.id, updates, { new: true });
      return ApiResponse.success(res, 'Vehicle updated', updated);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async deleteVehicle(req: AuthenticatedRequest, res: Response) {
    try {
      const vehicle = await VehicleModel.findById(req.params.id);
      if (!vehicle) return ApiResponse.error(res, 'Vehicle not found', 404);
      if (vehicle.userId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      await VehicleModel.findByIdAndDelete(req.params.id);
      return ApiResponse.success(res, 'Vehicle removed from garage');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
