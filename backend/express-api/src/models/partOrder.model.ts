import mongoose, { Schema, Document, Model } from 'mongoose';

export type PaymentMethod = 'CASH_ON_DELIVERY' | 'JAZZCASH' | 'EASYPAISA' | 'CARD';

export interface IPartOrder extends Document {
  partId: mongoose.Types.ObjectId;
  buyerId: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  price: number;
  deliveryAddress: string;
  buyerPhone: string;
  paymentMethod: PaymentMethod;
  status: 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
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
      enum: ['CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      default: 'CONFIRMED',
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

export const PartOrderModel: Model<IPartOrder> =
  mongoose.models.PartOrder || mongoose.model<IPartOrder>('PartOrder', PartOrderSchema);
