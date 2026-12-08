import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ComplaintModel } from '../models/complaint.model.js';
import { ActivityLogModel } from '../models/activityLog.model.js';

export class ComplaintController {
  static async createComplaint(req: AuthenticatedRequest, res: Response) {
    try {
      const { subject, category, description, requestId } = req.body;
      if (!subject?.trim() || !description?.trim()) {
        return ApiResponse.error(res, 'Subject and description are required', 400);
      }

      const complaint = await ComplaintModel.create({
        userId: new mongoose.Types.ObjectId(req.user!.id),
        requestId: requestId ? new mongoose.Types.ObjectId(requestId) : undefined,
        subject: subject.trim(),
        category: category || 'OTHER',
        description: description.trim(),
        status: 'OPEN',
      });

      return ApiResponse.success(res, 'Complaint submitted', complaint, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMyComplaints(req: AuthenticatedRequest, res: Response) {
    try {
      const complaints = await ComplaintModel.find({
        userId: new mongoose.Types.ObjectId(req.user!.id),
      })
        .populate('requestId', 'serviceCategory status')
        .sort({ createdAt: -1 });

      return ApiResponse.success(res, 'My complaints', complaints);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async listAllComplaints(req: AuthenticatedRequest, res: Response) {
    try {
      const complaints = await ComplaintModel.find()
        .populate('userId', 'name email role phone')
        .populate('requestId', 'serviceCategory status')
        .sort({ createdAt: -1 });

      return ApiResponse.success(res, 'All complaints', complaints);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async updateComplaintStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, adminNote } = req.body;
      const complaint = await ComplaintModel.findById(req.params.id);
      if (!complaint) return ApiResponse.error(res, 'Complaint not found', 404);

      if (status) complaint.status = status;
      if (adminNote !== undefined) complaint.adminNote = adminNote;
      if (status === 'RESOLVED' || status === 'DISMISSED') {
        complaint.resolvedBy = new mongoose.Types.ObjectId(req.user!.id);
        complaint.resolvedAt = new Date();
      }
      await complaint.save();

      await ActivityLogModel.create({
        actorId: new mongoose.Types.ObjectId(req.user!.id),
        actorRole: req.user!.role,
        action: `COMPLAINT_${complaint.status}`,
        targetType: 'Complaint',
        targetId: complaint._id.toString(),
        details: adminNote || `Status updated to ${complaint.status}`,
      });

      return ApiResponse.success(res, 'Complaint updated', complaint);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
