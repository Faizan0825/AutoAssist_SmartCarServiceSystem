import mongoose, { Schema, Document, Model } from 'mongoose';

/** NOT_SELECTED: the customer booked somebody else. REJECTED: the customer declined this offer. */
export type BidStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'NOT_SELECTED' | 'WITHDRAWN' | 'EXPIRED';

export interface INegotiationStep {
  by: 'MECHANIC' | 'CUSTOMER';
  action: 'OFFER' | 'COUNTER' | 'ACCEPT_COUNTER' | 'DECLINE_COUNTER' | 'DECLINE' | 'WITHDRAW';
  amount?: number;
  note?: string;
  at: Date;
}

export interface IBid extends Document {
  requestId: mongoose.Types.ObjectId;
  mechanicId: mongoose.Types.ObjectId;
  laborCost: number;
  partsCost: number;
  inspectionFee: number;
  totalCost: number;
  estimatedArrivalMinutes: number;
  estimatedCompletionMinutes?: number;
  acceptedCustomerBudget?: boolean;
  note?: string;
  partsIncluded: boolean;
  /** The customer's counter-offer that the mechanic has not answered yet. */
  counterAmount?: number;
  counterNote?: string;
  negotiation: INegotiationStep[];
  status: BidStatus;
  score?: number;
  distanceKm?: number;
  recommendationLabel?: string;
  scoreBreakdown?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const BidSchema = new Schema<IBid>(
  {
    requestId: { type: Schema.Types.ObjectId, ref: 'ServiceRequest', required: true, index: true },
    mechanicId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    laborCost: { type: Number, required: true },
    partsCost: { type: Number, default: 0 },
    inspectionFee: { type: Number, default: 0 },
    totalCost: { type: Number, required: true },
    estimatedArrivalMinutes: { type: Number, required: true },
    estimatedCompletionMinutes: { type: Number, default: 60 },
    acceptedCustomerBudget: { type: Boolean, default: false },
    note: { type: String, trim: true, maxlength: 500 },
    partsIncluded: { type: Boolean, default: true },
    counterAmount: { type: Number, min: 1 },
    counterNote: { type: String, trim: true, maxlength: 500 },
    negotiation: {
      type: [
        {
          _id: false,
          by: { type: String, enum: ['MECHANIC', 'CUSTOMER'], required: true },
          action: { type: String, required: true },
          amount: Number,
          note: String,
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'NOT_SELECTED', 'WITHDRAWN', 'EXPIRED'],
      default: 'PENDING',
    },
    score: { type: Number },
    distanceKm: { type: Number },
    recommendationLabel: { type: String },
    scoreBreakdown: { type: Schema.Types.Mixed },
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

BidSchema.index({ requestId: 1, mechanicId: 1 }, { unique: true });
// The database itself refuses a second accepted offer for the same request
BidSchema.index({ requestId: 1 }, { unique: true, partialFilterExpression: { status: 'ACCEPTED' }, name: 'one_accepted_bid' });
BidSchema.index({ mechanicId: 1, status: 1 });

export const BidModel: Model<IBid> =
  mongoose.models.Bid || mongoose.model<IBid>('Bid', BidSchema);

export default BidModel;
