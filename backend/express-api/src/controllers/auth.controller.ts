import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ReviewModel } from '../models/review.model.js';
import { ACTIVE_JOB_STATUSES, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { AuthService } from '../services/auth.service.js';
import { checkCode, sendCode } from '../services/otp.service.js';
import { PUBLIC_MECHANIC_FIELDS, submitVerification, updateProfile } from '../services/profile.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { firstName } from '../utils/wording.js';
import { gallery, withBadges } from '../services/trust.service.js';
import { emitSocketEvent } from '../services/notification.service.js';

export class AuthController {
  static async register(req: Request, res: Response) {
    const { acceptedTerms: _, ...data } = req.body;
    return ApiResponse.success(res, 'Account created', await AuthService.register(data), 201);
  }

  static async login(req: Request, res: Response) {
    return ApiResponse.success(res, 'Signed in', await AuthService.login(req.body));
  }

  static async google(req: Request, res: Response) {
    return ApiResponse.success(res, 'Google account checked', await AuthService.googleSignIn(req.body));
  }

  static async refresh(req: Request, res: Response) {
    return ApiResponse.success(res, 'Token refreshed', await AuthService.refresh(req.body.refreshToken));
  }

  static async logout(req: AuthenticatedRequest, res: Response) {
    await AuthService.logout(req.user!.id, req.user!.sessionId);
    return ApiResponse.success(res, 'Signed out');
  }

  static async forgotPassword(req: Request, res: Response) {
    const result = await AuthService.forgotPassword(req.body.email);
    return ApiResponse.success(res, 'If this account exists, we have sent a code to its email address', result);
  }

  static async resetPassword(req: Request, res: Response) {
    await AuthService.resetPassword(req.body.email, req.body.token, req.body.newPassword);
    return ApiResponse.success(res, 'Your password was changed. Please sign in.');
  }

  static async changePassword(req: AuthenticatedRequest, res: Response) {
    const { newPassword, currentPassword } = req.body;
    await AuthService.changePassword(req.user!.id, req.user!.sessionId, newPassword, currentPassword);
    return ApiResponse.success(res, 'Your password was changed');
  }

  static async sendVerificationCode(req: AuthenticatedRequest, res: Response) {
    const user = (await UserModel.findById(req.user!.id))!;
    const isEmail = req.body.channel === 'EMAIL';
    if (isEmail ? user.emailVerified : user.phoneVerified) throw new HttpError(409, 'This is already confirmed');
    const result = await sendCode(
      user._id.toString(),
      isEmail ? 'VERIFY_EMAIL' : 'VERIFY_PHONE',
      isEmail ? user.email : user.phone
    );
    return ApiResponse.success(res, 'Code sent', result);
  }

  static async verifyCode(req: AuthenticatedRequest, res: Response) {
    const user = (await UserModel.findById(req.user!.id))!;
    const isEmail = req.body.channel === 'EMAIL';
    const target = isEmail ? user.email : user.phone;
    await checkCode(user._id.toString(), isEmail ? 'VERIFY_EMAIL' : 'VERIFY_PHONE', target, req.body.code);
    const updated = await UserModel.findOneAndUpdate(
      // The number could have been changed in the meantime
      { _id: user._id, ...(isEmail ? { email: target } : { phone: target }) },
      isEmail ? { emailVerified: true } : { phoneVerified: true },
      { new: true }
    );
    if (!updated) throw new HttpError(409, 'Please ask for a new code');
    return ApiResponse.success(res, 'Confirmed', updated);
  }

  static async saveFcmToken(req: AuthenticatedRequest, res: Response) {
    // A phone belongs to whoever signed in on it last
    await UserModel.updateMany({ fcmToken: req.body.fcmToken }, { $unset: { fcmToken: 1 } });
    await UserModel.updateOne({ _id: req.user!.id }, { fcmToken: req.body.fcmToken });
    return ApiResponse.success(res, 'Push notifications are on');
  }

  static async getProfile(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Your profile', await UserModel.findById(req.user!.id));
  }

  static async updateProfile(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Profile saved', await updateProfile(req.user!, req.body));
  }

  static async submitVerification(req: AuthenticatedRequest, res: Response) {
    const mechanic = await submitVerification(req.user!.id, req.body);
    // The verification queue in the admin portal updates without a refresh
    emitSocketEvent('staff', 'verification_updated', { mechanicId: req.user!.id, status: mechanic.verificationStatus });
    return ApiResponse.success(res, 'Sent for approval', mechanic);
  }

  static async toggleAvailability(req: AuthenticatedRequest, res: Response) {
    const user = (await UserModel.findById(req.user!.id))!;
    const isAvailable = req.body.isAvailable ?? !user.isAvailable;
    if (isAvailable && !user.isApproved) throw new HttpError(403, 'You can go online after your profile is approved');
    user.isAvailable = isAvailable;
    // Mechanics who travel get jobs near the place where they are now
    if (req.body.coordinates && user.workMode !== 'WORKSHOP') {
      user.location = { type: 'Point', coordinates: req.body.coordinates };
    }
    await user.save();
    return ApiResponse.success(res, 'Availability updated', { isAvailable });
  }

  static async getMechanicPublicProfile(req: Request, res: Response) {
    const mechanic = await UserModel.findOne({
      _id: req.params.id,
      role: 'MECHANIC',
      isApproved: true,
      accountStatus: 'ACTIVE',
    }).select(PUBLIC_MECHANIC_FIELDS);
    if (!mechanic) throw new HttpError(404, 'Mechanic not found');
    const reviews = await ReviewModel.find({ mechanicId: mechanic._id, isHidden: { $ne: true } })
      .select('-reportedBy -reportReason -requestId')
      .populate('customerId', 'name')
      .sort({ createdAt: -1 })
      .limit(20);
    return ApiResponse.success(res, 'Mechanic profile', {
      mechanic: withBadges(mechanic.toJSON()),
      gallery: await gallery(mechanic._id),
      reviews: reviews.map((review) => {
        const json = review.toJSON() as any;
        return { ...json, customerId: { name: firstName(json.customerId?.name) } };
      }),
    });
  }

  static async requestDeletion(req: AuthenticatedRequest, res: Response) {
    const user = (await UserModel.findById(req.user!.id))!;
    if (user.role === 'ADMIN') throw new HttpError(403, 'Staff accounts are removed by a Super Admin');
    if (user.passwordHash && !(await bcrypt.compare(req.body.password || '', user.passwordHash))) {
      throw new HttpError(400, 'Your password is not correct');
    }
    const busy = await ServiceRequestModel.exists({
      $or: [{ customerId: user._id }, { assignedMechanicId: user._id }],
      status: { $in: [...ACTIVE_JOB_STATUSES, 'OPEN', 'BIDDING', 'COMPLETED', 'DISPUTED'] },
    });
    if (busy) throw new HttpError(409, 'Please finish or cancel your open requests and bookings first');
    user.deletionRequestedAt = new Date();
    if (user.role === 'MECHANIC') user.isAvailable = false;
    await user.save();
    return ApiResponse.success(res, 'We have received your request to delete the account', user);
  }

  static async cancelDeletion(req: AuthenticatedRequest, res: Response) {
    const user = await UserModel.findByIdAndUpdate(req.user!.id, { $unset: { deletionRequestedAt: 1 } }, { new: true });
    return ApiResponse.success(res, 'Your account stays', user);
  }

  static async block(req: AuthenticatedRequest, res: Response) {
    if (req.params.userId === req.user!.id) throw new HttpError(400, 'You cannot block yourself');
    await UserModel.updateOne({ _id: req.user!.id }, { $addToSet: { blockedUserIds: req.params.userId } });
    return ApiResponse.success(res, 'Blocked');
  }

  static async unblock(req: AuthenticatedRequest, res: Response) {
    await UserModel.updateOne({ _id: req.user!.id }, { $pull: { blockedUserIds: req.params.userId } });
    return ApiResponse.success(res, 'No longer blocked');
  }
}
