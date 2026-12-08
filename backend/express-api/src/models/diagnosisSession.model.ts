import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IDiagnosisSession extends Document {
  customerId: mongoose.Types.ObjectId;
  vehicleId?: mongoose.Types.ObjectId;
  symptoms: string[];
  matchedRules: mongoose.Types.ObjectId[];
  possibleCauses: string[];
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  recommendedAction: string;
  serviceCategory: string;
  createdAt: Date;
  updatedAt: Date;
}

const DiagnosisSessionSchema = new Schema<IDiagnosisSession>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    symptoms: { type: [String], required: true },
    matchedRules: [{ type: Schema.Types.ObjectId, ref: 'DiagnosisRule' }],
    possibleCauses: { type: [String], default: [] },
    severity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'LOW',
    },
    recommendedAction: { type: String, default: '' },
    serviceCategory: { type: String, default: 'General Service' },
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

export const DiagnosisSessionModel: Model<IDiagnosisSession> =
  mongoose.models.DiagnosisSession ||
  mongoose.model<IDiagnosisSession>('DiagnosisSession', DiagnosisSessionSchema);

export default DiagnosisSessionModel;
