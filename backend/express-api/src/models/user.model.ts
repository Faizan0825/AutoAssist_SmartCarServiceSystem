import mongoose, { Schema, Document, Model } from 'mongoose';

export type UserRole = 'CUSTOMER' | 'MECHANIC' | 'ADMIN';

export const ADMIN_ROLES = ['SUPER_ADMIN', 'OPERATIONS', 'VERIFICATION', 'FINANCE', 'SUPPORT', 'ANALYST'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';

export interface IUser extends Document {
  name: string;
  email: string;
  /** Missing for people who only sign in with Google. */
  passwordHash?: string;
  googleId?: string;
  phone: string;
  role: UserRole;
  adminRole?: AdminRole;
  accountStatus: AccountStatus;
  suspendedReason?: string;
  deletionRequestedAt?: Date;
  emailVerified: boolean;
  phoneVerified: boolean;
  acceptedTermsAt?: Date;
  avatarId?: mongoose.Types.ObjectId;
  language: 'en' | 'ur';
  mutedNotifications: string[];
  blockedUserIds: mongoose.Types.ObjectId[];
  savedAddresses: { label: string; address: string; area: string; coordinates?: number[] }[];
  serviceCategories: string[];
  serviceRadiusKm: number;
  workMode: 'MOBILE' | 'WORKSHOP' | 'BOTH';
  documents: { kind: 'CNIC_FRONT' | 'CNIC_BACK' | 'WORKSHOP_PHOTO' | 'CNIC_SELFIE' | 'CERTIFICATE' | 'OTHER'; fileId: mongoose.Types.ObjectId }[];
  verificationNote?: string;
  /** Booked jobs that are not finished yet; compared with the platform's limit when a job is booked. */
  activeJobs: number;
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
  fcmToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String },
    googleId: { type: String },
    phone: { type: String, required: true, trim: true, index: true },
    role: {
      type: String,
      enum: ['CUSTOMER', 'MECHANIC', 'ADMIN'],
      default: 'CUSTOMER',
    },
    adminRole: { type: String, enum: ADMIN_ROLES },
    accountStatus: { type: String, enum: ['ACTIVE', 'SUSPENDED', 'DELETED'], default: 'ACTIVE', index: true },
    suspendedReason: { type: String, trim: true },
    deletionRequestedAt: { type: Date },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    acceptedTermsAt: { type: Date },
    avatarId: { type: Schema.Types.ObjectId, ref: 'StoredFile' },
    language: { type: String, enum: ['en', 'ur'], default: 'en' },
    mutedNotifications: { type: [String], default: [] },
    blockedUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    savedAddresses: {
      type: [{ label: String, address: String, area: String, coordinates: { type: [Number], default: undefined } }],
      default: [],
    },
    serviceCategories: { type: [String], default: [] },
    serviceRadiusKm: { type: Number, default: 25, min: 1, max: 200 },
    workMode: { type: String, enum: ['MOBILE', 'WORKSHOP', 'BOTH'], default: 'BOTH' },
    documents: {
      type: [
        {
          _id: false,
          kind: { type: String, enum: ['CNIC_FRONT', 'CNIC_BACK', 'WORKSHOP_PHOTO', 'CNIC_SELFIE', 'CERTIFICATE', 'OTHER'], required: true },
          fileId: { type: Schema.Types.ObjectId, ref: 'StoredFile', required: true },
        },
      ],
      default: [],
    },
    verificationNote: { type: String, trim: true },
    activeJobs: { type: Number, default: 0, min: 0 },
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
    // Mechanics wait for staff; everyone else is approved. Old accounts without the field read the same way.
    isApproved: {
      type: Boolean,
      default: function (this: { role?: string }) {
        return this.role !== 'MECHANIC';
      },
    },
    workshopName: { type: String, trim: true },
    cnic: { type: String, trim: true },
    certificateNumber: { type: String, trim: true },
    verificationStatus: {
      type: String,
      enum: ['UNSUBMITTED', 'PENDING', 'VERIFIED', 'REJECTED'],
      default: 'UNSUBMITTED',
    },
    fcmToken: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: any, ret: Record<string, any>) => {
        ret.id = ret._id;
        delete ret.__v;
        ret.hasPassword = !!ret.passwordHash;
        for (const field of ['passwordHash', 'googleId', 'fcmToken', 'refreshTokenHash', 'resetTokenHash', 'resetTokenExpires']) {
          delete ret[field];
        }
        return ret;
      },
    },
  }
);

UserSchema.index({ location: '2dsphere' }, { sparse: true });
UserSchema.index({ googleId: 1 }, { unique: true, sparse: true });
UserSchema.index({ role: 1, isApproved: 1, isAvailable: 1 });

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default UserModel;
