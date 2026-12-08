import fs from 'node:fs';
import { JWT } from 'google-auth-library';
import { Server as SocketIOServer } from 'socket.io';
import { ENV } from '../config/environment.js';
import { NOTIFICATION_TEXTS, NotificationKey } from '../config/notificationTexts.js';
import { NotificationModel, NotificationType, OPTIONAL_NOTIFICATIONS } from '../models/notification.model.js';
import { getSettings } from '../models/platformSettings.model.js';
import { UserModel } from '../models/user.model.js';
import { logger } from '../utils/logger.js';

let io: SocketIOServer | null = null;

export function registerSocketIO(server: SocketIOServer) {
  io = server;
}

/** Someone who is in several of the rooms receives the event once. */
export function emitSocketEvent(rooms: string | string[], event: string, payload: unknown) {
  io?.to(rooms).emit(event, payload);
}

export function disconnectUser(userId: string) {
  io?.in(`user_${userId}`).disconnectSockets(true);
}

/** Firebase Cloud Messaging (HTTP v1). FIREBASE_SERVICE_ACCOUNT is the key file's path or its JSON. */
const firebase = (() => {
  if (!ENV.FIREBASE_SERVICE_ACCOUNT) return null;
  try {
    const raw = ENV.FIREBASE_SERVICE_ACCOUNT.trim();
    const key = JSON.parse(raw.startsWith('{') ? raw : fs.readFileSync(raw, 'utf8'));
    return {
      projectId: key.project_id as string,
      client: new JWT({
        email: key.client_email,
        key: key.private_key,
        scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
      }),
    };
  } catch (error: any) {
    logger.error(`[Push] FIREBASE_SERVICE_ACCOUNT can't be used: ${error.message}`);
    return null;
  }
})();

export const pushReady = () => !!firebase;

async function push(userId: string, token: string, title: string, body: string, data: Record<string, unknown>) {
  if (!firebase) return false;
  try {
    const { token: accessToken } = await firebase.client.getAccessToken();
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${firebase.projectId}/messages:send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value)])),
        },
      }),
    });
    // The app was removed from this phone
    if (response.status === 404) await UserModel.updateOne({ _id: userId, fcmToken: token }, { $unset: { fcmToken: 1 } });
    return response.ok;
  } catch (error: any) {
    logger.warn(`[Push] ${error.message}`);
    return false;
  }
}

const fill = (text: string, values: Record<string, unknown>) =>
  text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));

export class NotificationService {
  static async sendToUser(params: {
    userId: string;
    title: string;
    body: string;
    type: NotificationType;
    data?: Record<string, unknown>;
  }) {
    try {
      const user = await UserModel.findById(params.userId).select('fcmToken mutedNotifications accountStatus').lean();
      if (!user || user.accountStatus !== 'ACTIVE') return null;
      if (OPTIONAL_NOTIFICATIONS.includes(params.type) && user.mutedNotifications?.includes(params.type)) return null;

      const data = { type: params.type, ...params.data };
      const notification = await NotificationModel.create({
        ...params,
        fcmDispatched: user.fcmToken
          ? await push(params.userId, user.fcmToken, params.title, params.body, data)
          : false,
      });
      emitSocketEvent(`user_${params.userId}`, 'notification', notification.toJSON());
      return notification;
    } catch (error: any) {
      // A repair must never fail because a notification could not be delivered
      logger.error(`[Notification] ${error.message}`);
      return null;
    }
  }
}

/** Sends one of the standard texts in the language of the person who gets it. */
export async function notify(
  userId: unknown,
  key: NotificationKey,
  values: Record<string, unknown> = {},
  data: Record<string, unknown> = {}
): Promise<void> {
  try {
    const id = String(userId);
    const [user, settings] = await Promise.all([UserModel.findById(id).select('language').lean(), getSettings()]);
    const text = NOTIFICATION_TEXTS[key];
    const custom = settings.notificationTemplates?.[key];
    const [title, body] = user?.language === 'ur' ? text.ur : [custom?.title || text.en[0], custom?.body || text.en[1]];
    await NotificationService.sendToUser({
      userId: id,
      title: fill(title, values),
      body: fill(body, values),
      type: text.type,
      data,
    });
  } catch (error: any) {
    logger.error(`[Notification] ${error.message}`);
  }
}
