import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { VehicleModel } from '../models/vehicle.model.js';

export class RepairHistoryController {
  static async createRepairRecord(req: AuthenticatedRequest, res: Response) {
    try {
      const record = await RepairHistoryModel.create({
        ...req.body,
        mechanicId: req.user!.role === 'MECHANIC' ? new mongoose.Types.ObjectId(req.user!.id) : req.body.mechanicId,
      });
      return ApiResponse.success(res, 'Repair record created', record, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMyRepairHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const filter: any = {};
      if (req.user!.role === 'CUSTOMER') {
        filter.customerId = new mongoose.Types.ObjectId(req.user!.id);
      } else if (req.user!.role === 'MECHANIC') {
        filter.mechanicId = new mongoose.Types.ObjectId(req.user!.id);
      }

      const records = await RepairHistoryModel.find(filter)
        .populate('vehicleId', 'make model year licensePlate')
        .populate('mechanicId', 'name phone')
        .populate('customerId', 'name email')
        .sort({ serviceDate: -1 });

      return ApiResponse.success(res, 'Repair history', records);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getVehicleHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const { vehicleId } = req.params;

      if (req.user!.role === 'CUSTOMER') {
        const vehicle = await VehicleModel.findById(vehicleId);
        if (!vehicle) return ApiResponse.error(res, 'Vehicle not found', 404);
        if (vehicle.userId.toString() !== req.user!.id) {
          return ApiResponse.error(res, 'Access denied', 403);
        }
      }

      const records = await RepairHistoryModel.find({
        vehicleId: new mongoose.Types.ObjectId(vehicleId),
      })
        .populate('mechanicId', 'name phone avgRating')
        .sort({ serviceDate: -1 });

      // Simple price comparison within same category
      const enriched = await Promise.all(
        records.map(async (r) => {
          const similar = await RepairHistoryModel.find({
            serviceCategory: r.serviceCategory,
            _id: { $ne: r._id },
          }).select('totalCost');

          const data = r.toJSON() as any;
          if (similar.length >= 3) {
            const avg = similar.reduce((s, x) => s + x.totalCost, 0) / similar.length;
            data.marketAvg = Math.round(avg);
            data.vsMarket = r.totalCost > avg * 1.3 ? 'above' : r.totalCost < avg * 0.7 ? 'below' : 'normal';
          } else {
            data.marketAvg = null;
          }
          return data;
        })
      );

      return ApiResponse.success(res, 'Vehicle repair history', enriched);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
