import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { NotificationModel } from '../models/notification.model.js';

export class NotificationController {
  static async listMyNotifications(req: AuthenticatedRequest, res: Response) {
    try {
      const notifications = await NotificationModel.find({
        userId: new mongoose.Types.ObjectId(req.user!.id),
      })
        .sort({ createdAt: -1 })
        .limit(50);

      return ApiResponse.success(res, 'Notifications', notifications);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async markRead(req: AuthenticatedRequest, res: Response) {
    try {
      await NotificationModel.updateMany(
        {
          userId: new mongoose.Types.ObjectId(req.user!.id),
          isRead: false,
        },
        { isRead: true }
      );
      return ApiResponse.success(res, 'Notifications marked as read');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
