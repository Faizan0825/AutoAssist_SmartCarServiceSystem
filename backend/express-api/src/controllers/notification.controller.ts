import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { NotificationModel } from '../models/notification.model.js';
import { ApiResponse } from '../utils/apiResponse.js';

export class NotificationController {
  static async listMyNotifications(req: AuthenticatedRequest, res: Response) {
    const before = typeof req.query.before === 'string' && mongoose.isValidObjectId(req.query.before) ? req.query.before : null;
    const notifications = await NotificationModel.find({
      userId: req.user!.id,
      ...(before && { _id: { $lt: before } }),
    })
      .sort({ _id: -1 })
      .limit(50);
    return ApiResponse.success(res, 'Notifications', notifications);
  }

  static async unreadCount(req: AuthenticatedRequest, res: Response) {
    const count = await NotificationModel.countDocuments({ userId: req.user!.id, isRead: false });
    return ApiResponse.success(res, 'Unread notifications', { count });
  }

  static async markRead(req: AuthenticatedRequest, res: Response) {
    await NotificationModel.updateMany(
      { userId: req.user!.id, isRead: false, ...(req.params.id && { _id: req.params.id }) },
      { isRead: true }
    );
    return ApiResponse.success(res, 'Marked as read');
  }
}
