import mongoose, { Schema, Document, Model } from 'mongoose';

export type ServiceRequestStatus =
  | 'OPEN'
  | 'BIDDING'
  | 'ASSIGNED'
  | 'CONFIRMED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'INSPECTION'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'DISPUTED'
  | 'REFUNDED';

export const REQUEST_STATUSES: ServiceRequestStatus[] = [
  'OPEN', 'BIDDING', 'ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION',
  'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'CANCELLED', 'EXPIRED', 'DISPUTED', 'REFUNDED',
];
/** Booked and not finished: the mechanic is busy with it. */
export const ACTIVE_JOB_STATUSES: ServiceRequestStatus[] = [
  'ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS',
];

export interface IPriceRevision {
  _id: mongoose.Types.ObjectId;
  previousTotal: number;
  laborCost: number;
  partsCost: number;
  newTotal: number;
  reason: string;
  photoIds: mongoose.Types.ObjectId[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  createdAt: Date;
  answeredAt?: Date;
}

export const WARRANTY_STATES = ['OPEN', 'FIXED', 'REJECTED'] as const;

export interface IWarrantyClaim {
  description: string;
  photoIds: mongoose.Types.ObjectId[];
  status: (typeof WARRANTY_STATES)[number];
  createdAt: Date;
  resolvedAt?: Date;
  /** What the mechanic did, or why staff turned the claim down. */
  note?: string;
}

export interface IStatusChange {
  status: string;
  at: Date;
  byId?: mongoose.Types.ObjectId;
  note?: string;
}

export const PROBLEM_STARTED = ['JUST_NOW', 'MINUTES_30', 'HOUR_1', 'DAY_1', 'WEEK_1'] as const;

export interface IServiceRequest extends Document {
  customerId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  diagnosisId?: mongoose.Types.ObjectId;
  serviceCategory: string;
  carModelName?: string;
  description: string;
  location?: {
    type: 'Point';
    coordinates: [number, number];
  };
  address?: string;
  contactPhone?: string;
  carStarts?: 'YES' | 'SOMETIMES' | 'NO';
  /** When the customer first noticed the problem. */
  problemStarted?: (typeof PROBLEM_STARTED)[number];
  status: ServiceRequestStatus;
  requestNumber?: string;
  area?: string;
  landmark?: string;
  canDrive?: boolean;
  urgency: 'NORMAL' | 'URGENT';
  attachmentIds: mongoose.Types.ObjectId[];
  mechanicsNotified: number;
  acceptedBidId?: mongoose.Types.ObjectId;
  bookedAt?: Date;
  originalPrice?: number;
  /** What the customer has agreed to pay so far; only changes when the customer approves a revision. */
  agreedPrice?: number;
  agreedScope?: string;
  commissionPercent?: number;
  serviceFee?: number;
  /** The customer tells this code to the mechanic on arrival. */
  startCode?: string;
  startCodeAttempts: number;
  priceRevisions: mongoose.Types.DocumentArray<IPriceRevision>;
  statusHistory: IStatusChange[];
  statusBeforeDispute?: ServiceRequestStatus;
  beforePhotoIds: mongoose.Types.ObjectId[];
  afterPhotoIds: mongoose.Types.ObjectId[];
  mechanicLocation?: { coordinates: number[]; at: Date };
  completedAt?: Date;
  /** The same fault came back within the warranty days: the mechanic fixes it again without charge. */
  warrantyClaim?: IWarrantyClaim;
  /** The mechanic shows the before and after photos of this job on their public profile. */
  showcase?: boolean;
  /** The mechanic's feedback about the customer; only staff can see it. */
  customerFeedback?: { rating: number; comment?: string };
  cancelReason?: string;
  cancelledBy?: mongoose.Types.ObjectId;
  assignedMechanicId?: mongoose.Types.ObjectId;
  /** Mechanics who said they are not interested; the request is no longer listed for them. */
  declinedByMechanicIds?: mongoose.Types.ObjectId[];
  scheduledDate?: Date;
  estimatedCost?: number;
  finalCost?: number;
  offeredBudget?: number;
  mediaUrls?: string[];
  expiresAt?: Date;
  maxRadiusKm?: number;
  notes?: string;
  isEmergency: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceRequestSchema = new Schema<IServiceRequest>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    diagnosisId: { type: Schema.Types.ObjectId, ref: 'DiagnosisSession' },
    serviceCategory: { type: String, required: true, trim: true },
    carModelName: { type: String, trim: true },
    description: { type: String, required: true, trim: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
      },
    },
    address: { type: String, trim: true },
    contactPhone: { type: String, trim: true },
    carStarts: { type: String, enum: ['YES', 'SOMETIMES', 'NO'] },
    problemStarted: { type: String, enum: PROBLEM_STARTED },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'OPEN',
      index: true,
    },
    requestNumber: { type: String },
    area: { type: String, trim: true, maxlength: 120 },
    landmark: { type: String, trim: true, maxlength: 200 },
    canDrive: { type: Boolean },
    urgency: { type: String, enum: ['NORMAL', 'URGENT'], default: 'NORMAL' },
    attachmentIds: { type: [Schema.Types.ObjectId], ref: 'StoredFile', default: [] },
    mechanicsNotified: { type: Number, default: 0 },
    acceptedBidId: { type: Schema.Types.ObjectId, ref: 'Bid' },
    bookedAt: { type: Date },
    originalPrice: { type: Number },
    agreedPrice: { type: Number },
    agreedScope: { type: String },
    commissionPercent: { type: Number },
    serviceFee: { type: Number },
    startCode: { type: String, select: false },
    startCodeAttempts: { type: Number, default: 0 },
    priceRevisions: {
      type: [
        new Schema<IPriceRevision>({
          previousTotal: { type: Number, required: true },
          laborCost: { type: Number, required: true, min: 0 },
          partsCost: { type: Number, required: true, min: 0 },
          newTotal: { type: Number, required: true },
          reason: { type: String, required: true, trim: true, maxlength: 1000 },
          photoIds: { type: [Schema.Types.ObjectId], default: [] },
          status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'], default: 'PENDING' },
          createdAt: { type: Date, default: Date.now },
          answeredAt: { type: Date },
        }),
      ],
      default: [],
    },
    statusHistory: {
      type: [
        {
          _id: false,
          status: { type: String, required: true },
          at: { type: Date, default: Date.now },
          byId: { type: Schema.Types.ObjectId, ref: 'User' },
          note: String,
        },
      ],
      default: [],
    },
    statusBeforeDispute: { type: String, enum: REQUEST_STATUSES },
    beforePhotoIds: { type: [Schema.Types.ObjectId], default: [] },
    afterPhotoIds: { type: [Schema.Types.ObjectId], default: [] },
    mechanicLocation: {
      type: new Schema({ coordinates: { type: [Number], required: true }, at: { type: Date, required: true } }, { _id: false }),
    },
    completedAt: { type: Date },
    warrantyClaim: {
      type: new Schema(
        {
          description: { type: String, required: true, trim: true, maxlength: 2000 },
          photoIds: [{ type: Schema.Types.ObjectId, ref: 'StoredFile' }],
          status: { type: String, enum: WARRANTY_STATES, default: 'OPEN' },
          createdAt: { type: Date, default: Date.now },
          resolvedAt: Date,
          note: { type: String, trim: true, maxlength: 1000 },
        },
        { _id: false }
      ),
    },
    showcase: { type: Boolean, default: false, index: true },
    customerFeedback: {
      type: new Schema({ rating: { type: Number, min: 1, max: 5, required: true }, comment: String }, { _id: false }),
      select: false,
    },
    cancelReason: { type: String, trim: true, maxlength: 500 },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedMechanicId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    declinedByMechanicIds: { type: [Schema.Types.ObjectId], default: undefined, select: false },
    scheduledDate: { type: Date },
    estimatedCost: { type: Number },
    finalCost: { type: Number },
    offeredBudget: { type: Number },
    mediaUrls: { type: [String], default: [] },
    expiresAt: { type: Date },
    maxRadiusKm: { type: Number, default: 25 },
    notes: { type: String, trim: true },
    isEmergency: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_: any, ret: Record<string, any>) => {
        ret.id = ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

ServiceRequestSchema.index({ location: '2dsphere' });
ServiceRequestSchema.index({ requestNumber: 1 }, { unique: true, sparse: true });
ServiceRequestSchema.index({ status: 1, expiresAt: 1 });
ServiceRequestSchema.index({ createdAt: -1 });

export const ServiceRequestModel: Model<IServiceRequest> =
  mongoose.models.ServiceRequest ||
  mongoose.model<IServiceRequest>('ServiceRequest', ServiceRequestSchema);

export default ServiceRequestModel;
