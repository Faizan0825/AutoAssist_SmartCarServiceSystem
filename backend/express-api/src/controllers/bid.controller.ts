import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { BidModel } from '../models/bid.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { NotificationService, emitSocketEvent } from '../services/notification.service.js';
import { RecommendationService } from '../services/recommendation.service.js';
import { rupees } from '../utils/wording.js';

export class BidController {
  static async submitBid(req: AuthenticatedRequest, res: Response) {
    try {
      const {
        requestId,
        laborCost,
        partsCost = 0,
        inspectionFee = 0,
        totalCost,
        estimatedArrivalMinutes,
        estimatedCompletionMinutes = 60,
        acceptCustomerBudget = false,
        note,
      } = req.body;

      const request = await ServiceRequestModel.findById(requestId);
      if (!request) return ApiResponse.error(res, 'Service request not found', 404);
      if (!['OPEN', 'BIDDING'].includes(request.status)) {
        return ApiResponse.error(res, 'This job is no longer open for offers', 400);
      }
      if (request.expiresAt && new Date(request.expiresAt) < new Date()) {
        return ApiResponse.error(res, 'The time for offers on this job is over', 400);
      }

      const existing = await BidModel.findOne({
        requestId: new mongoose.Types.ObjectId(requestId),
        mechanicId: new mongoose.Types.ObjectId(req.user!.id),
      });
      if (existing && existing.status !== 'REJECTED') {
        return ApiResponse.error(res, 'You have already sent an offer for this job', 400);
      }

      const mechanic = await UserModel.findById(req.user!.id);
      if (!mechanic?.isApproved) {
        return ApiResponse.error(res, 'Your mechanic account must be approved by an admin before bidding', 403);
      }

      const finalTotal =
        acceptCustomerBudget && request.offeredBudget
          ? request.offeredBudget
          : Number(totalCost) || Number(laborCost) + Number(partsCost) + Number(inspectionFee);

      const finalLabor =
        acceptCustomerBudget && request.offeredBudget
          ? request.offeredBudget
          : Number(laborCost);

      if (!Number.isFinite(finalTotal) || finalTotal <= 0) {
        return ApiResponse.error(res, 'Bid price must be greater than zero', 400);
      }

      // A mechanic whose offer was declined may send a new one while bidding is still open
      if (existing) await existing.deleteOne();

      const bid = await BidModel.create({
        requestId: new mongoose.Types.ObjectId(requestId),
        mechanicId: new mongoose.Types.ObjectId(req.user!.id),
        laborCost: finalLabor,
        partsCost: Number(partsCost) || 0,
        inspectionFee: Number(inspectionFee) || 0,
        totalCost: finalTotal,
        estimatedArrivalMinutes: Number(estimatedArrivalMinutes),
        estimatedCompletionMinutes: Number(estimatedCompletionMinutes) || 60,
        acceptedCustomerBudget: !!acceptCustomerBudget,
        note,
        status: 'PENDING',
      });

      if (request.status === 'OPEN') {
        await ServiceRequestModel.findByIdAndUpdate(requestId, { status: 'BIDDING' });
      }

      // Run Hybrid Recommendation Engine (Rule-based filtering + Weighted normalization + KNN similarity)
      const rankedBids = await RecommendationService.rankBidsForRequest(requestId);
      const createdPopulated = rankedBids.find((b) => b._id.toString() === bid._id.toString()) || bid;

      // Broadcast real-time update to customer & request room
      emitSocketEvent(`request_${requestId}`, 'bid_received', {
        requestId,
        bid: createdPopulated,
        rankedBids,
      });

      await NotificationService.sendToUser({
        userId: request.customerId.toString(),
        title: acceptCustomerBudget ? 'A mechanic accepted your price' : 'New offer from a mechanic',
        body: `${mechanic.name}: ${rupees(finalTotal)}, can arrive in ${estimatedArrivalMinutes} min.`,
        type: 'BID_RECEIVED',
        data: { requestId, bidId: bid._id.toString() },
      });

      return ApiResponse.success(res, 'Bid submitted successfully', createdPopulated, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async listBidsForRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const { requestId } = req.params;
      const request = await ServiceRequestModel.findById(requestId);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);

      if (req.user!.role === 'CUSTOMER' && request.customerId.toString() !== req.user!.id) {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      const ranked = await RecommendationService.rankBidsForRequest(requestId);
      return ApiResponse.success(res, 'Bids for request', ranked);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async rejectBid(req: AuthenticatedRequest, res: Response) {
    try {
      const bid = await BidModel.findById(req.params.bidId);
      if (!bid) return ApiResponse.error(res, 'Bid not found', 404);

      const request = await ServiceRequestModel.findById(bid.requestId);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);
      if (request.customerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Only the request owner can reject a bid', 403);
      }
      if (bid.status !== 'PENDING') {
        return ApiResponse.error(res, `Bid is already ${bid.status}`, 400);
      }

      bid.status = 'REJECTED';
      await bid.save();

      emitSocketEvent(`request_${bid.requestId.toString()}`, 'bid_updated', {
        requestId: bid.requestId.toString(),
        bidId: bid._id.toString(),
        status: 'REJECTED',
      });

      return ApiResponse.success(res, 'Bid rejected', bid);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async acceptBid(req: AuthenticatedRequest, res: Response) {
    try {
      const { bidId } = req.body;
      if (!bidId) return ApiResponse.error(res, 'bidId is required', 400);

      const existingBid = await BidModel.findById(bidId);
      if (!existingBid) return ApiResponse.error(res, 'Bid not found', 404);

      const request = await ServiceRequestModel.findById(existingBid.requestId);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);
      if (request.customerId.toString() !== req.user!.id) {
        return ApiResponse.error(res, 'Only the customer who created this request can accept bids', 403);
      }

      // Atomic lock on ServiceRequest so only ONE mechanic can ever win a request
      const lockedRequest = await ServiceRequestModel.findOneAndUpdate(
        { _id: existingBid.requestId, status: { $in: ['OPEN', 'BIDDING'] } },
        {
          status: 'ASSIGNED',
          assignedMechanicId: existingBid.mechanicId,
          estimatedCost: existingBid.totalCost,
        },
        { new: true }
      );

      if (!lockedRequest) {
        return ApiResponse.error(res, 'A bid has already been accepted or request is closed', 409);
      }

      // Atomically mark chosen bid ACCEPTED and reject all other bids
      const acceptedBid = await BidModel.findOneAndUpdate(
        { _id: existingBid._id, status: 'PENDING' },
        { status: 'ACCEPTED' },
        { new: true }
      );

      await BidModel.updateMany(
        { requestId: existingBid.requestId, _id: { $ne: existingBid._id } },
        { status: 'REJECTED' }
      );

      emitSocketEvent(`request_${existingBid.requestId.toString()}`, 'bid_accepted', {
        requestId: existingBid.requestId.toString(),
        acceptedBidId: existingBid._id.toString(),
        assignedMechanicId: existingBid.mechanicId.toString(),
        status: 'ASSIGNED',
      });
      // Let every mechanic's request list drop this job
      emitSocketEvent('mechanics_pool', 'request_updated', {
        requestId: existingBid.requestId.toString(),
        status: 'ASSIGNED',
      });

      await Promise.all([
        NotificationService.sendToUser({
          userId: existingBid.mechanicId.toString(),
          title: 'You got the job',
          body: `The customer accepted your offer of ${rupees(existingBid.totalCost)}. Open the job to call them or get directions.`,
          type: 'BID_ACCEPTED',
          data: { requestId: existingBid.requestId.toString(), bidId: existingBid._id.toString() },
        }),
        NotificationService.sendToUser({
          userId: request.customerId.toString(),
          title: 'Mechanic booked',
          body: `Agreed price: ${rupees(existingBid.totalCost)}. You can now call or message the mechanic.`,
          type: 'BID_ACCEPTED',
          data: { requestId: existingBid.requestId.toString(), bidId: existingBid._id.toString() },
        }),
      ]);

      return ApiResponse.success(res, 'Bid accepted atomically. Mechanic assigned.', {
        bid: acceptedBid,
        request: lockedRequest,
      });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getMyBids(req: AuthenticatedRequest, res: Response) {
    try {
      const bids = await BidModel.find({
        mechanicId: new mongoose.Types.ObjectId(req.user!.id),
      })
        .populate('requestId', 'serviceCategory carModelName description status address offeredBudget isEmergency createdAt expiresAt')
        .sort({ createdAt: -1 });

      return ApiResponse.success(res, 'My bids', bids);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
