import mongoose, { Schema, Document, Model } from 'mongoose';

export type Severity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface IDiagnosisRule extends Document {
  symptomTags: string[];
  question: string;
  possibleCauses: string[];
  severity: Severity;
  recommendedAction: string;
  serviceCategory: string;
  isActive: boolean;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DiagnosisRuleSchema = new Schema<IDiagnosisRule>(
  {
    symptomTags: { type: [String], required: true },
    question: { type: String, required: true, trim: true },
    possibleCauses: { type: [String], required: true },
    severity: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      required: true,
    },
    recommendedAction: { type: String, required: true, trim: true },
    serviceCategory: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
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

export const DiagnosisRuleModel: Model<IDiagnosisRule> =
  mongoose.models.DiagnosisRule ||
  mongoose.model<IDiagnosisRule>('DiagnosisRule', DiagnosisRuleSchema);

export default DiagnosisRuleModel;
