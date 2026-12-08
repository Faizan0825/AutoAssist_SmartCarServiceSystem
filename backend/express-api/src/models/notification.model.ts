import mongoose, { Schema, Document, Model } from 'mongoose';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  body: string;
  type: 'BID_RECEIVED' | 'BID_ACCEPTED' | 'STATUS_UPDATED' | 'CHAT_MESSAGE' | 'EMERGENCY_DISPATCH' | 'GENERAL';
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
      enum: ['BID_RECEIVED', 'BID_ACCEPTED', 'STATUS_UPDATED', 'CHAT_MESSAGE', 'EMERGENCY_DISPATCH', 'GENERAL'],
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
