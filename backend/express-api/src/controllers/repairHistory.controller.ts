import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { comparablePrices, judgePrice, priceStats } from '../services/pricing.service.js';

export class RepairHistoryController {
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
        .populate('mechanicId', 'name')
        .populate('customerId', 'name')
        .sort({ serviceDate: -1 });

      return ApiResponse.success(res, 'Repair history', records);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getVehicleHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const { vehicleId } = req.params;

      if (req.user!.role !== 'ADMIN') {
        const vehicle = await VehicleModel.findById(vehicleId);
        if (!vehicle) return ApiResponse.error(res, 'Vehicle not found', 404);
        if (vehicle.userId.toString() !== req.user!.id) {
          return ApiResponse.error(res, 'Access denied', 403);
        }
      }

      const records = await RepairHistoryModel.find({
        vehicleId: new mongoose.Types.ObjectId(vehicleId),
      })
        .populate('mechanicId', 'name avgRating')
        .sort({ serviceDate: -1 });

      // Compared with the median of confirmed payments; no comparison when there are too few
      const categories = [...new Set(records.map((r) => r.serviceCategory))];
      const stats = new Map(
        await Promise.all(categories.map(async (c) => [c, priceStats(await comparablePrices(c))] as const))
      );
      const enriched = records.map((r) => {
        const data = r.toJSON() as any;
        const usual = stats.get(r.serviceCategory);
        data.marketAvg = usual ? Math.round(usual.median) : null;
        if (usual) data.vsMarket = { HIGH: 'above', LOW: 'below', USUAL: 'normal' }[judgePrice(r.totalCost, usual)];
        return data;
      });
      return ApiResponse.success(res, 'Vehicle repair history', enriched);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
