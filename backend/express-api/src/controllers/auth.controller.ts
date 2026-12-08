import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service.js';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';

export class AuthController {
  static async register(req: Request, res: Response) {
    try {
      const result = await AuthService.register(req.body);
      return ApiResponse.success(res, 'User registered successfully', result, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async login(req: Request, res: Response) {
    try {
      const result = await AuthService.login(req.body);
      return ApiResponse.success(res, 'Login successful', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 401);
    }
  }

  static async refresh(req: Request, res: Response) {
    try {
      const { refreshToken } = req.body;
      const result = await AuthService.refresh(refreshToken);
      return ApiResponse.success(res, 'Token refreshed', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 401);
    }
  }

  static async logout(req: AuthenticatedRequest, res: Response) {
    try {
      await AuthService.logout(req.user!.id);
      return ApiResponse.success(res, 'Logged out successfully');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async forgotPassword(req: Request, res: Response) {
    try {
      const result = await AuthService.forgotPassword(req.body.email);
      return ApiResponse.success(res, 'If an account exists, a password reset token has been generated', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async resetPassword(req: Request, res: Response) {
    try {
      const { email, token, newPassword } = req.body;
      const result = await AuthService.resetPassword(email, token, newPassword);
      return ApiResponse.success(res, 'Password reset successfully', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async saveFcmToken(req: AuthenticatedRequest, res: Response) {
    try {
      const { fcmToken } = req.body;
      if (!fcmToken) return ApiResponse.error(res, 'fcmToken is required', 400);
      await AuthService.saveFcmToken(req.user!.id, fcmToken);
      return ApiResponse.success(res, 'FCM token saved');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const { UserModel } = await import('../models/user.model.js');
      const user = await UserModel.findById(req.user!.id);
      if (!user) return ApiResponse.error(res, 'User not found', 404);
      return ApiResponse.success(res, 'Current authenticated profile', user);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async updateProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const { UserModel } = await import('../models/user.model.js');
      const allowed = ['name', 'phone', 'address', 'bio', 'specializations', 'workshopName', 'cnic', 'certificateNumber'];
      const updates: Record<string, any> = {};
      for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
      }
      if (req.body.experienceYears !== undefined) {
        const years = Number(req.body.experienceYears);
        if (!Number.isInteger(years) || years < 0 || years > 70) {
          return ApiResponse.error(res, 'Years of experience must be between 0 and 70', 400);
        }
        updates.experienceYears = years;
      }
      if (req.body.cnic || req.body.certificateNumber) {
        updates.verificationStatus = 'PENDING';
      }
      const user = await UserModel.findByIdAndUpdate(req.user!.id, updates, { new: true });
      if (!user) return ApiResponse.error(res, 'User not found', 404);
      return ApiResponse.success(res, 'Profile updated successfully', user);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMechanicPublicProfile(req: Request, res: Response) {
    try {
      const { UserModel } = await import('../models/user.model.js');
      const { ReviewModel } = await import('../models/review.model.js');
      const mechanic = await UserModel.findOne({ _id: req.params.id, role: 'MECHANIC' })
        .select('name phone address bio specializations workshopName avgRating totalReviews experienceYears completedJobs isAvailable isApproved verificationStatus createdAt');
      if (!mechanic) return ApiResponse.error(res, 'Mechanic not found', 404);

      const reviews = await ReviewModel.find({ mechanicId: mechanic._id })
        .populate('customerId', 'name')
        .sort({ createdAt: -1 })
        .limit(20);

      return ApiResponse.success(res, 'Mechanic profile', { mechanic, reviews });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async toggleAvailability(req: AuthenticatedRequest, res: Response) {
    try {
      const { UserModel } = await import('../models/user.model.js');
      const user = await UserModel.findById(req.user!.id);
      if (!user) return ApiResponse.error(res, 'User not found', 404);
      user.isAvailable = typeof req.body.isAvailable === 'boolean' ? req.body.isAvailable : !user.isAvailable;
      await user.save();
      return ApiResponse.success(res, 'Availability updated', { isAvailable: user.isAvailable });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
