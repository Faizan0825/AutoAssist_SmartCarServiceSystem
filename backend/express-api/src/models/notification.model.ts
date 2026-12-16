import mongoose, { Schema, Document, Model } from 'mongoose';

export const NOTIFICATION_TYPES = [
  'NEW_REQUEST', 'EMERGENCY_DISPATCH', 'BID_RECEIVED', 'COUNTER_OFFER', 'BID_ACCEPTED', 'STATUS_UPDATED',
  'PRICE_REVISION', 'PAYMENT', 'CHAT_MESSAGE', 'ACCOUNT', 'SUPPORT', 'ANNOUNCEMENT', 'GENERAL', 'REMINDER',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** People can switch these off; the others concern a booking, money or their account. */
export const OPTIONAL_NOTIFICATIONS: NotificationType[] = ['NEW_REQUEST', 'CHAT_MESSAGE', 'ANNOUNCEMENT'];

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  body: string;
  type: NotificationType;
  data?: Record<string, any>;
  isRead: boolean;
  fcmDispatched: boolean;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'GENERAL',
    },
    data: { type: Schema.Types.Mixed },
    isRead: { type: Boolean, default: false },
    fcmDispatched: { type: Boolean, default: false },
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

export const NotificationModel: Model<INotification> =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);
