import mongoose, { Schema, Document, Model } from 'mongoose';

export type PaymentMethod = 'CASH_ON_DELIVERY' | 'JAZZCASH' | 'EASYPAISA' | 'CARD';

/** REQUESTED until the seller accepts (CONFIRMED) or declines. */
export const ORDER_STATUSES = ['REQUESTED', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'DECLINED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const OPEN_ORDER_STATUSES: OrderStatus[] = ['REQUESTED', 'CONFIRMED', 'SHIPPED'];

export interface IPartOrder extends Document {
  partId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  price: number;
  deliveryAddress: string;
  buyerPhone: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

const PartOrderSchema = new Schema<IPartOrder>(
  {
    partId: { type: Schema.Types.ObjectId, ref: 'SparePart', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    price: { type: Number, required: true },
    deliveryAddress: { type: String, required: true, trim: true },
    buyerPhone: { type: String, required: true, trim: true },
    paymentMethod: {
      type: String,
      enum: ['CASH_ON_DELIVERY', 'JAZZCASH', 'EASYPAISA', 'CARD'],
      default: 'CASH_ON_DELIVERY',
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'REQUESTED',
    },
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

// One waiting request per buyer and part
PartOrderSchema.index({ partId: 1, buyerId: 1 }, { unique: true, partialFilterExpression: { status: 'REQUESTED' } });

export const PartOrderModel: Model<IPartOrder> =
  mongoose.models.PartOrder || mongoose.model<IPartOrder>('PartOrder', PartOrderSchema);
