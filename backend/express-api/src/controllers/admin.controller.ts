import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { UserModel } from '../models/user.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { ServiceBookingModel } from '../models/serviceBooking.model.js';
import { SparePartModel } from '../models/sparePart.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ActivityLogModel } from '../models/activityLog.model.js';
import { ComplaintModel } from '../models/complaint.model.js';
import { PartOrderModel } from '../models/partOrder.model.js';

export class AdminController {
  static async listUsers(req: AuthenticatedRequest, res: Response) {
    try {
      const { role } = req.query as Record<string, string>;
      const filter: any = {};
      if (role) filter.role = role;

      const users = await UserModel.find(filter).sort({ createdAt: -1 });
      return ApiResponse.success(res, 'Users list', users);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async toggleMechanicApproval(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const { isApproved } = req.body;

      const user = await UserModel.findById(id);
      if (!user) return ApiResponse.error(res, 'User not found', 404);

      user.isApproved = typeof isApproved === 'boolean' ? isApproved : !user.isApproved;
      user.verificationStatus = user.isApproved ? 'VERIFIED' : 'REJECTED';
      await user.save();

      await ActivityLogModel.create({
        actorId: new mongoose.Types.ObjectId(req.user!.id),
        actorRole: req.user!.role,
        action: user.isApproved ? 'MECHANIC_APPROVED' : 'MECHANIC_REVOKED',
        targetType: 'User',
        targetId: user._id.toString(),
        details: `${user.name} (${user.email}) approval set to ${user.isApproved}`,
      });

      return ApiResponse.success(res, `User approval set to ${user.isApproved}`, user);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getAnalytics(req: AuthenticatedRequest, res: Response) {
    try {
      const [
        totalUsers,
        totalMechanics,
        pendingMechanics,
        totalRequests,
        openRequests,
        emergencyRequests,
        totalBookings,
        totalParts,
        completedRepairs,
        openComplaints,
        totalOrders,
      ] = await Promise.all([
        UserModel.countDocuments(),
        UserModel.countDocuments({ role: 'MECHANIC' }),
        UserModel.countDocuments({ role: 'MECHANIC', isApproved: false }),
        ServiceRequestModel.countDocuments(),
        ServiceRequestModel.countDocuments({ status: { $in: ['OPEN', 'BIDDING'] } }),
        ServiceRequestModel.countDocuments({ isEmergency: true }),
        ServiceBookingModel.countDocuments(),
        SparePartModel.countDocuments(),
        RepairHistoryModel.find().select('totalCost'),
        ComplaintModel.countDocuments({ status: { $in: ['OPEN', 'IN_REVIEW'] } }),
        PartOrderModel.countDocuments(),
      ]);

      const totalRevenue = completedRepairs.reduce((sum, r) => sum + (r.totalCost || 0), 0);

      return ApiResponse.success(res, 'Platform analytics', {
        totalUsers,
        totalMechanics,
        pendingMechanics,
        totalRequests,
        openRequests,
        emergencyRequests,
        totalBookings,
        totalParts,
        totalRevenue,
        openComplaints,
        totalOrders,
      });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async listReviews(req: AuthenticatedRequest, res: Response) {
    try {
      const reviews = await ReviewModel.find()
        .populate('customerId', 'name email')
        .populate('mechanicId', 'name email')
        .sort({ createdAt: -1 })
        .limit(100);
      return ApiResponse.success(res, 'All reviews', reviews);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async deleteReview(req: AuthenticatedRequest, res: Response) {
    try {
      const review = await ReviewModel.findByIdAndDelete(req.params.id);
      if (!review) return ApiResponse.error(res, 'Review not found', 404);

      // Recalculate mechanic rating
      const remaining = await ReviewModel.find({ mechanicId: review.mechanicId });
      const avg = remaining.length
        ? Math.round((remaining.reduce((s, r) => s + r.rating, 0) / remaining.length) * 10) / 10
        : 0;
      await UserModel.findByIdAndUpdate(review.mechanicId, {
        avgRating: avg,
        totalReviews: remaining.length,
      });

      await ActivityLogModel.create({
        actorId: new mongoose.Types.ObjectId(req.user!.id),
        actorRole: req.user!.role,
        action: 'REVIEW_DELETED',
        targetType: 'Review',
        targetId: req.params.id,
        details: `Moderated review (rating ${review.rating})`,
      });

      return ApiResponse.success(res, 'Review removed');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async listActivityLogs(req: AuthenticatedRequest, res: Response) {
    try {
      const logs = await ActivityLogModel.find()
        .populate('actorId', 'name email role')
        .sort({ createdAt: -1 })
        .limit(100);
      return ApiResponse.success(res, 'Admin activity logs', logs);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getDetailedReports(req: AuthenticatedRequest, res: Response) {
    try {
      const [requestsByStatus, bookingsByStatus, ordersByStatus, topMechanics] = await Promise.all([
        ServiceRequestModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        ServiceBookingModel.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
        PartOrderModel.aggregate([
          { $group: { _id: '$status', count: { $sum: 1 }, revenue: { $sum: '$price' } } },
        ]),
        UserModel.find({ role: 'MECHANIC', isApproved: true })
          .select('name avgRating totalReviews address')
          .sort({ avgRating: -1 })
          .limit(5),
      ]);

      return ApiResponse.success(res, 'Detailed platform reports', {
        requestsByStatus,
        bookingsByStatus,
        ordersByStatus,
        topMechanics,
      });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
