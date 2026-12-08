import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ServiceService } from '../services/service.service.js';
import { ApiResponse } from '../utils/apiResponse.js';

export class ServiceController {
  static async getBookings(req: AuthenticatedRequest, res: Response) {
    try {
      if (req.user?.role === 'ADMIN' || req.user?.role === 'MECHANIC') {
        const bookings = await ServiceService.listAllBookings(req.user);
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
      const updated = await ServiceService.updateStatus(req.user!, id, status, currentStage);
      return ApiResponse.success(res, 'Booking status updated', updated);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getBookingById(req: AuthenticatedRequest, res: Response) {
    try {
      const booking = await ServiceService.getBookingById(
        req.params.id,
        req.user!.id,
        req.user!.role
      );
      return ApiResponse.success(res, 'Fetched booking', booking);
    } catch (error: any) {
      const code = error.message === 'Access denied' ? 403 : error.message === 'Booking not found' ? 404 : 400;
      return ApiResponse.error(res, error.message, code);
    }
  }

  static async cancelBooking(req: AuthenticatedRequest, res: Response) {
    try {
      const booking = await ServiceService.cancelBooking(
        req.params.id,
        req.user!.id,
        req.user!.role
      );
      return ApiResponse.success(res, 'Booking cancelled', booking);
    } catch (error: any) {
      const code = error.message === 'Access denied' ? 403 : error.message === 'Booking not found' ? 404 : 400;
      return ApiResponse.error(res, error.message, code);
    }
  }

  static async checkAvailability(req: AuthenticatedRequest, res: Response) {
    try {
      const dateStr = (req.query.date as string) || new Date().toISOString();
      const availability = await ServiceService.getBayAvailability(new Date(dateStr));
      return ApiResponse.success(res, 'Workshop bay availability', availability);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
