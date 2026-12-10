import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IRepairHistory extends Document {
  requestId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  mechanicId?: mongoose.Types.ObjectId;
  serviceCategory: string;
  description: string;
  /** What the mechanic found, written when the job was finished. */
  confirmedFault?: string;
  partsUsed: Array<{ name: string; cost: number }>;
  laborCost: number;
  totalCost: number;
  serviceDate: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RepairHistorySchema = new Schema<IRepairHistory>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest' },
    bookingId: { type: Schema.Types.ObjectId, ref: 'ServiceBooking' },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User' },
    serviceCategory: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    confirmedFault: { type: String, trim: true },
    partsUsed: [
      {
        name: { type: String, required: true },
        cost: { type: Number, required: true },
      },
    ],
    laborCost: { type: Number, default: 0 },
    totalCost: { type: Number, required: true },
    serviceDate: { type: Date, required: true },
    notes: { type: String, trim: true },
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

export const RepairHistoryModel: Model<IRepairHistory> =
  mongoose.models.RepairHistory ||
  mongoose.model<IRepairHistory>('RepairHistory', RepairHistorySchema);

export default RepairHistoryModel;
