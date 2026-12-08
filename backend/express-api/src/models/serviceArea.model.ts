import mongoose, { Schema, Document, Model } from 'mongoose';
import { jsonOptions } from '../utils/modelJson.js';

export interface IServiceArea extends Document {
  city: string;
  zone?: string;
  /** [lng, lat] */
  center: number[];
  coverageKm: number;
  matchRadiusKm: number;
  maxMatchRadiusKm: number;
  emergencyEnabled: boolean;
  isActive: boolean;
}

const ServiceAreaSchema = new Schema<IServiceArea>(
  {
    city: { type: String, required: true, trim: true },
    zone: { type: String, trim: true },
    center: {
      type: [Number],
      required: true,
      validate: (v: number[]) => v.length === 2 && Math.abs(v[0]) <= 180 && Math.abs(v[1]) <= 90,
    },
    coverageKm: { type: Number, default: 40, min: 1, max: 500 },
    matchRadiusKm: { type: Number, default: 15, min: 1, max: 200 },
    maxMatchRadiusKm: { type: Number, default: 50, min: 1, max: 200 },
    emergencyEnabled: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: jsonOptions() }
);

export const ServiceAreaModel: Model<IServiceArea> =
  mongoose.models.ServiceArea || mongoose.model<IServiceArea>('ServiceArea', ServiceAreaSchema);
