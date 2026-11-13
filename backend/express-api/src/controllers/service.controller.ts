import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ServiceService } from '../services/service.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export class ServiceController {
  static async getBookings(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user?.role === 'ADMIN' || req.user?.role === 'MECHANIC') {
        const bookings = await ServiceService.listAllBookings();
        return ApiResponse.success(res, 'Fetched all bookings', bookings);
      }
      const bookings = await ServiceService.listUserBookings(req.user!.id);
      return ApiResponse.success(res, 'Fetched user bookings', bookings);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async createBooking(req: AuthenticatedRequest, res: Response) {
    try {
      const booking = await ServiceService.createBooking({
        ...req.body,
        userId: req.user!.id,
      });
      return ApiResponse.success(res, 'Service appointment created', booking, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async updateStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const { status, currentStage } = req.body;
      const updated = await ServiceService.updateStatus(id, status, currentStage);
      return ApiResponse.success(res, 'Booking status updated', updated);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
