import mongoose, { Schema, Document, Model } from 'mongoose';
import { jsonOptions } from '../utils/modelJson.js';

/** How customers can pay in the apps. */
export const PAYMENT_METHODS = ['CASH', 'EASYPAISA', 'JAZZCASH'] as const;
/** Also card and bank transfer, which only appear in the workshop's own records from before the app. */
export const RECORDED_PAYMENT_METHODS = [...PAYMENT_METHODS, 'CARD', 'BANK_TRANSFER'] as const;
export type PaymentMethod = (typeof RECORDED_PAYMENT_METHODS)[number];
export type PaymentStatus = 'PENDING' | 'AWAITING_MECHANIC' | 'PAID' | 'REFUNDED';

/** Invoice, payment, commission and refund of one finished job. Amounts are whole rupees. */
export interface IPayment extends Document {
  invoiceNumber: string;
  requestId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  mechanicId: mongoose.Types.ObjectId;
  originalPrice: number;
  laborCost: number;
  partsCost: number;
  inspectionFee: number;
  additionalCost: number;
  serviceFee: number;
  discount: number;
  total: number;
  commissionPercent: number;
  commission: number;
  mechanicNet: number;
  commissionSettledAt?: Date;
  method?: PaymentMethod;
  status: PaymentStatus;
  customerMarkedPaidAt?: Date;
  paidAt?: Date;
  refund?: { amount: number; reason: string; byId: mongoose.Types.ObjectId; at: Date };
  createdAt: Date;
}

const amount = { type: Number, required: true, min: 0 };

const PaymentSchema = new Schema<IPayment>(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest', required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalPrice: amount,
    laborCost: amount,
    partsCost: amount,
    inspectionFee: amount,
    additionalCost: amount,
    serviceFee: amount,
    discount: { ...amount, default: 0 },
    total: amount,
    commissionPercent: amount,
    commission: amount,
    mechanicNet: amount,
    commissionSettledAt: { type: Date },
    method: { type: String, enum: RECORDED_PAYMENT_METHODS },
    status: {
      type: String,
      enum: ['PENDING', 'AWAITING_MECHANIC', 'PAID', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    customerMarkedPaidAt: { type: Date },
    paidAt: { type: Date, index: true },
    refund: {
      type: new Schema(
        {
          amount: { type: Number, required: true, min: 1 },
          reason: { type: String, required: true },
          byId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          at: { type: Date, required: true },
        },
        { _id: false }
      ),
    },
  },
  { timestamps: true, toJSON: jsonOptions() }
);

export const PaymentModel: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>('Payment', PaymentSchema);
