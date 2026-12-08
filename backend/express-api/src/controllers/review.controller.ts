import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';

export class ReviewController {
  static async submitReview(req: AuthenticatedRequest, res: Response) {
    try {
      const { requestId, mechanicId, rating, comment } = req.body;

      if (!requestId || !mechanicId || !rating) {
        return ApiResponse.error(res, 'requestId, mechanicId, and rating are required', 400);
      }

      if (rating < 1 || rating > 5) {
        return ApiResponse.error(res, 'Rating must be between 1 and 5', 400);
      }

      // Verify request is COMPLETED and belongs to this customer
      const request = await ServiceRequestModel.findById(requestId);
      if (!request) return ApiResponse.error(res, 'Service request not found', 404);
      if (request.status !== 'COMPLETED') {
        return ApiResponse.error(res, 'Can only review completed service requests', 400);
      }
      if (request.customerId.toString() !== req.user!.id) {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      const review = await ReviewModel.create({
        requestId: new mongoose.Types.ObjectId(requestId),
        customerId: new mongoose.Types.ObjectId(req.user!.id),
        mechanicId: new mongoose.Types.ObjectId(mechanicId),
        rating,
        comment,
      });

      // Recalculate mechanic's average rating
      const allReviews = await ReviewModel.find({
        mechanicId: new mongoose.Types.ObjectId(mechanicId),
      });
      const avgRating = allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;
      await UserModel.findByIdAndUpdate(mechanicId, {
        avgRating: Math.round(avgRating * 10) / 10,
        totalReviews: allReviews.length,
      });

      return ApiResponse.success(res, 'Review submitted', review, 201);
    } catch (error: any) {
      if (error.code === 11000) {
        return ApiResponse.error(res, 'You have already reviewed this service request', 400);
      }
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMechanicReviews(req: Request, res: Response) {
    try {
      const { mechanicId } = req.params;

      const reviews = await ReviewModel.find({
        mechanicId: new mongoose.Types.ObjectId(mechanicId),
      })
        .populate('customerId', 'name')
        .sort({ createdAt: -1 });

      const avgRating = reviews.length
        ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
        : 0;

      return ApiResponse.success(res, 'Mechanic reviews', { reviews, avgRating, total: reviews.length });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
