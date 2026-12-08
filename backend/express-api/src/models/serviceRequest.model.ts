import mongoose, { Schema, Document, Model } from 'mongoose';

export type ServiceRequestStatus =
  | 'OPEN'
  | 'BIDDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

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
  status: ServiceRequestStatus;
  assignedMechanicId?: mongoose.Types.ObjectId;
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
    status: {
      type: String,
      enum: ['OPEN', 'BIDDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
      default: 'OPEN',
      index: true,
    },
    assignedMechanicId: { type: Schema.Types.ObjectId, ref: 'User' },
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

export const ServiceRequestModel: Model<IServiceRequest> =
  mongoose.models.ServiceRequest ||
  mongoose.model<IServiceRequest>('ServiceRequest', ServiceRequestSchema);

export default ServiceRequestModel;
