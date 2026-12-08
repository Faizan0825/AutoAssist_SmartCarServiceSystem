import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { UserModel } from '../models/user.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { logger } from '../utils/logger.js';

let ioInstance: SocketIOServer | null = null;

export function registerSocketIO(io: SocketIOServer) {
  ioInstance = io;
}

export function emitSocketEvent(room: string, event: string, payload: any) {
  if (ioInstance) {
    ioInstance.to(room).emit(event, payload);
  }
}

export class NotificationService {
  static async sendToUser(params: {
    userId: string;
    title: string;
    body: string;
    type: 'BID_RECEIVED' | 'BID_ACCEPTED' | 'STATUS_UPDATED' | 'CHAT_MESSAGE' | 'EMERGENCY_DISPATCH' | 'GENERAL';
    data?: Record<string, any>;
  }) {
    try {
      const user = await UserModel.findById(params.userId).select('fcmToken');
      let fcmDispatched = false;

      // Dispatch via Firebase Cloud Messaging if user has an FCM token & server key is configured
      const fcmKey = process.env.FIREBASE_SERVER_KEY;
      if (user?.fcmToken && fcmKey) {
        try {
          const res = await fetch('https://fcm.googleapis.com/fcm/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `key=${fcmKey}`,
            },
            body: JSON.stringify({
              to: user.fcmToken,
              notification: { title: params.title, body: params.body },
              data: { type: params.type, ...(params.data || {}) },
            }),
          });
          fcmDispatched = res.ok;
        } catch (err: any) {
          logger.warn(`[FCM] Delivery failed: ${err.message}`);
        }
      } else {
        logger.info(`[Notification] (${params.type}) -> User ${params.userId}: ${params.title} — ${params.body}`);
      }

      const notification = await NotificationModel.create({
        userId: new mongoose.Types.ObjectId(params.userId),
        title: params.title,
        body: params.body,
        type: params.type,
        data: params.data,
        fcmDispatched,
      });

      // Also emit over Socket.IO for real-time web/mobile listeners
      if (ioInstance) {
        ioInstance.to(`user_${params.userId}`).emit('notification', notification.toJSON());
      }

      return notification;
    } catch (error: any) {
      logger.error(`[NotificationService] Failed: ${error.message}`);
      return null;
    }
  }
}
