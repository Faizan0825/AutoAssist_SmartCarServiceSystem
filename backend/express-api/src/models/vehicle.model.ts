import mongoose, { Schema, Document, Model } from 'mongoose';

export type FuelType = 'PETROL' | 'DIESEL' | 'ELECTRIC' | 'HYBRID' | 'CNG';

export interface IVehicle extends Omit<Document, 'model'> {
  userId: mongoose.Types.ObjectId;
  make: string;
  model: string;
  /** Missing only for cars from the workshop's old records, which did not note the year. */
  year?: number;
  licensePlate: string;
  vin?: string;
  mileage: number;
  fuelType: FuelType;
  transmission?: 'MANUAL' | 'AUTOMATIC';
  photoId?: mongoose.Types.ObjectId;
  isDefault: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleSchema = new Schema<IVehicle>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    make: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    // The apps always ask for the year; only imported workshop records come without one
    year: { type: Number },
    licensePlate: { type: String, required: true, uppercase: true, trim: true, index: true },
    vin: { type: String, uppercase: true, trim: true },
    mileage: { type: Number, required: true, default: 0 },
    fuelType: {
      type: String,
      enum: ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID', 'CNG'],
      default: 'PETROL',
    },
    transmission: { type: String, enum: ['MANUAL', 'AUTOMATIC'] },
    photoId: { type: Schema.Types.ObjectId, ref: 'StoredFile' },
    isDefault: { type: Boolean, default: false },
    // Old requests and invoices still refer to a removed car
    isDeleted: { type: Boolean, default: false },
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

export const VehicleModel: Model<IVehicle> =
  mongoose.models.Vehicle || mongoose.model<IVehicle>('Vehicle', VehicleSchema);

export default VehicleModel;
