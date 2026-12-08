import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { refreshRating } from '../services/review.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { firstName } from '../utils/wording.js';

export class ReviewController {
  static async submitReview(req: AuthenticatedRequest, res: Response) {
    const { requestId, ...ratings } = req.body;
    const request = await ServiceRequestModel.findOne({ _id: requestId, customerId: req.user!.id });
    if (!request) throw new HttpError(404, 'Request not found');
    if (!['COMPLETED', 'CLOSED'].includes(request.status) || !request.assignedMechanicId) {
      throw new HttpError(409, 'You can rate the mechanic after the repair');
    }
    try {
      const review = await ReviewModel.create({
        ...ratings,
        requestId,
        customerId: req.user!.id,
        mechanicId: request.assignedMechanicId, // always the mechanic who did the job
      });
      await refreshRating(request.assignedMechanicId);
      return ApiResponse.success(res, 'Thank you for your review', review, 201);
    } catch (error: any) {
      if (error.code === 11000) throw new HttpError(409, 'You have already rated this repair');
      throw error;
    }
  }

  static async getMechanicReviews(req: Request, res: Response) {
    const reviews = await ReviewModel.find({ mechanicId: req.params.mechanicId, isHidden: { $ne: true } })
      .select('-reportedBy -reportReason -requestId')
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    const avgRating = reviews.length
      ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
      : 0;
    return ApiResponse.success(res, 'Reviews', {
      reviews: reviews.map((review) => {
        const json = review.toJSON() as any;
        return { ...json, customerId: { name: firstName(json.customerId?.name) } };
      }),
      avgRating,
      total: reviews.length,
    });
  }

  /** A mechanic can ask staff to look at an unfair or insulting review. It stays visible until they decide. */
  static async reportReview(req: AuthenticatedRequest, res: Response) {
    const result = await ReviewModel.updateOne(
      { _id: req.params.id, mechanicId: req.user!.id, reportedBy: null },
      { reportedBy: req.user!.id, reportReason: req.body.reason }
    );
    if (!result.modifiedCount) throw new HttpError(409, 'This review was already reported');
    return ApiResponse.success(res, 'Our team will look at this review');
  }
}
