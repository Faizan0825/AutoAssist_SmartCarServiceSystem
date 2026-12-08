import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/environment.js';
import { UserModel, UserRole } from '../models/user.model.js';

function signAccessToken(user: { _id: any; email: string; role: string }) {
  return jwt.sign(
    { id: user._id.toString(), email: user.email, role: user.role },
    ENV.JWT_SECRET,
    { expiresIn: '15m' }
  );
}

function generateRefreshToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export class AuthService {
  static async register(data: {
    name: string;
    email: string;
    password: string;
    phone: string;
    role?: UserRole;
  }) {
    const existing = await UserModel.findOne({ email: data.email.toLowerCase() });
    if (existing) {
      throw new Error('User with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const refreshToken = generateRefreshToken();

    const newUser = await UserModel.create({
      name: data.name,
      email: data.email.toLowerCase(),
      passwordHash,
      phone: data.phone,
      role: data.role || 'CUSTOMER',
      isApproved: data.role === 'MECHANIC' ? false : true,
      refreshTokenHash: hashToken(refreshToken),
    });

    const token = signAccessToken(newUser);
    return { user: newUser.toJSON(), token, refreshToken };
  }

  static async login(data: { email: string; password: string }) {
    const user = await UserModel.findOne({ email: data.email.toLowerCase() });
    if (!user) {
      throw new Error('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(data.password, user.passwordHash);
    if (!isMatch) {
      throw new Error('Invalid email or password');
    }

    const token = signAccessToken(user);
    const refreshToken = generateRefreshToken();
    user.refreshTokenHash = hashToken(refreshToken);
    await user.save();

    return { user: user.toJSON(), token, refreshToken };
  }

  static async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new Error('Refresh token is required');
    }

    const hashed = hashToken(refreshToken);
    const user = await UserModel.findOne({ refreshTokenHash: hashed });
    if (!user) {
      throw new Error('Invalid or expired refresh token');
    }

    // Rotate refresh token
    const newRefreshToken = generateRefreshToken();
    user.refreshTokenHash = hashToken(newRefreshToken);
    await user.save();

    const token = signAccessToken(user);
    return { token, refreshToken: newRefreshToken, user: user.toJSON() };
  }

  static async logout(userId: string) {
    await UserModel.findByIdAndUpdate(userId, { $unset: { refreshTokenHash: 1 } });
  }

  static async forgotPassword(email: string) {
    const user = await UserModel.findOne({ email: email.toLowerCase() });
    if (!user) {
      // Return generic success to prevent user enumeration
      return { sent: true };
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = hashToken(resetToken);
    user.resetTokenExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    return {
      sent: true,
      ...(ENV.NODE_ENV !== 'production' ? { devResetToken: resetToken } : {}),
    };
  }

  static async resetPassword(email: string, resetToken: string, newPassword: string) {
    const user = await UserModel.findOne({
      email: email.toLowerCase(),
      resetTokenHash: hashToken(resetToken),
      resetTokenExpires: { $gt: new Date() },
    });

    if (!user) {
      throw new Error('Invalid or expired password reset token');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    user.refreshTokenHash = undefined;
    await user.save();

    return { reset: true };
  }

  static async saveFcmToken(userId: string, fcmToken: string) {
    await UserModel.findByIdAndUpdate(userId, { fcmToken });
  }
}
