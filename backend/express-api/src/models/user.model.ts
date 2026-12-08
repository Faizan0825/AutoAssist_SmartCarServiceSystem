import mongoose, { Schema, Document, Model } from 'mongoose';

export type UserRole = 'CUSTOMER' | 'MECHANIC' | 'ADMIN';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  bio?: string;
  specializations?: string[];
  location?: { type: 'Point'; coordinates: [number, number] };
  address?: string;
  isAvailable?: boolean;
  avgRating?: number;
  totalReviews?: number;
  experienceYears?: number;
  completedJobs?: number;
  isApproved?: boolean;
  workshopName?: string;
  cnic?: string;
  certificateNumber?: string;
  verificationStatus?: 'UNSUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  refreshTokenHash?: string;
  resetTokenHash?: string;
  resetTokenExpires?: Date;
  fcmToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['CUSTOMER', 'MECHANIC', 'ADMIN'],
      default: 'CUSTOMER',
    },
    bio: { type: String, trim: true },
    specializations: { type: [String], default: [] },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] },
    },
    address: { type: String, trim: true },
    isAvailable: { type: Boolean, default: true },
    avgRating: { type: Number, default: 0 },
    totalReviews: { type: Number, default: 0 },
    experienceYears: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
    isApproved: { type: Boolean, default: true },
    workshopName: { type: String, trim: true },
    cnic: { type: String, trim: true },
    certificateNumber: { type: String, trim: true },
    verificationStatus: {
      type: String,
      enum: ['UNSUBMITTED', 'PENDING', 'VERIFIED', 'REJECTED'],
      default: 'UNSUBMITTED',
    },
    refreshTokenHash: { type: String },
    resetTokenHash: { type: String },
    resetTokenExpires: { type: Date },
    fcmToken: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: any, ret: Record<string, any>) => {
        ret.id = ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.refreshTokenHash;
        delete ret.resetTokenHash;
        return ret;
      },
    },
  }
);

UserSchema.index({ location: '2dsphere' }, { sparse: true });

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default UserModel;
