import mongoose, { Schema, Document, Model } from 'mongoose';

export type OtpPurpose = 'VERIFY_EMAIL' | 'VERIFY_PHONE' | 'RESET_PASSWORD';

export interface IOtp extends Document {
  userId: mongoose.Types.ObjectId;
  purpose: OtpPurpose;
  /** The address the code was sent to, so that a changed phone number needs a new code. */
  target: string;
  codeHash: string;
  attempts: number;
  sentAt: Date;
  expiresAt: Date;
}

const OtpSchema = new Schema<IOtp>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: ['VERIFY_EMAIL', 'VERIFY_PHONE', 'RESET_PASSWORD'], required: true },
  target: { type: String, required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
});
OtpSchema.index({ userId: 1, purpose: 1 }, { unique: true });
OtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpModel: Model<IOtp> = mongoose.models.Otp || mongoose.model<IOtp>('Otp', OtpSchema);
