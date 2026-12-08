import mongoose, { Schema, Document, Model } from 'mongoose';

export type ServiceStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'AWAITING_PARTS'
  | 'COMPLETED'
  | 'CANCELLED';

export type ServiceType =
  | 'ROUTINE_MAINTENANCE'
  | 'OIL_CHANGE'
  | 'BRAKE_SERVICE'
  | 'ENGINE_DIAGNOSTIC'
  | 'BATTERY_REPLACEMENT'
  | 'EMERGENCY_ROADSIDE_ASSISTANCE';

export interface IServiceBooking extends Document {
  userId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  mechanicId?: mongoose.Types.ObjectId;
  serviceType: ServiceType;
  status: ServiceStatus;
  scheduledDate: Date;
  notes?: string;
  estimatedCost?: number;
  finalCost?: number;
  currentStage?: string;
  bayNumber?: number;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceBookingSchema = new Schema<IServiceBooking>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User' },
    serviceType: {
      type: String,
      enum: [
        'ROUTINE_MAINTENANCE',
        'OIL_CHANGE',
        'BRAKE_SERVICE',
        'ENGINE_DIAGNOSTIC',
        'BATTERY_REPLACEMENT',
        'EMERGENCY_ROADSIDE_ASSISTANCE',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'AWAITING_PARTS', 'COMPLETED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    scheduledDate: { type: Date, required: true },
    notes: { type: String, trim: true },
    estimatedCost: { type: Number, default: 0 },
    finalCost: { type: Number },
    currentStage: { type: String, default: 'Appointment Booked' },
    bayNumber: { type: Number },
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

export const ServiceBookingModel: Model<IServiceBooking> =
  mongoose.models.ServiceBooking ||
  mongoose.model<IServiceBooking>('ServiceBooking', ServiceBookingSchema);

export default ServiceBookingModel;
