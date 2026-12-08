import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ChatMessageModel } from '../models/chatMessage.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { openConversation } from '../services/chat.service.js';
import { assertOwnFiles } from '../services/file.service.js';
import { emitSocketEvent, notify } from '../services/notification.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { maskContacts } from '../utils/phone.js';

const PEOPLE = [
  { path: 'senderId', select: 'name role avatarId' },
  { path: 'receiverId', select: 'name role avatarId' },
];

export class ChatController {
  static async getMessages(req: AuthenticatedRequest, res: Response) {
    const conversation = await openConversation(req.params.conversationId, req.user!.id);
    const before = typeof req.query.before === 'string' && mongoose.isValidObjectId(req.query.before) ? req.query.before : null;
    const messages = await ChatMessageModel.find({
      conversationId: conversation.id,
      ...(before && { _id: { $lt: before } }),
    })
      .populate(PEOPLE)
      .sort({ _id: -1 })
      .limit(100);

    const readAt = new Date();
    const read = await ChatMessageModel.updateMany(
      { conversationId: conversation.id, receiverId: req.user!.id, isRead: false },
      { isRead: true, readAt }
    );
    if (read.modifiedCount) {
      emitSocketEvent(`user_${conversation.otherId}`, 'messages_read', { conversationId: conversation.id, readAt });
    }
    return ApiResponse.success(res, 'Messages', messages.reverse());
  }

  static async getInfo(req: AuthenticatedRequest, res: Response) {
    const { request, otherId, isBooked, canWrite } = await openConversation(req.params.conversationId, req.user!.id);
    const [other, me] = await Promise.all([
      UserModel.findById(otherId).select('name role avatarId').lean(),
      UserModel.findById(req.user!.id).select('blockedUserIds').lean(),
    ]);
    return ApiResponse.success(res, 'Conversation', {
      other,
      isBooked,
      canWrite,
      isBlockedByMe: !!me?.blockedUserIds?.some((id) => id.toString() === otherId),
      request: {
        id: request._id, requestNumber: request.requestNumber, carModelName: request.carModelName, status: request.status,
      },
    });
  }

  static async sendMessage(req: AuthenticatedRequest, res: Response) {
    const { conversationId, fileId, coordinates } = req.body;
    const conversation = await openConversation(conversationId, req.user!.id);
    if (!conversation.canWrite) throw new HttpError(403, 'You can no longer write in this conversation');
    if (!conversation.isBooked && (fileId || coordinates)) {
      throw new HttpError(403, 'Photos and positions can be shared after the booking');
    }
    if (fileId) await assertOwnFiles([fileId], req.user!.id, 'CHAT');

    const created = await ChatMessageModel.create({
      conversationId,
      senderId: req.user!.id,
      receiverId: conversation.otherId,
      text: conversation.isBooked ? req.body.text : maskContacts(req.body.text),
      fileId,
      coordinates,
    });
    const message = await created.populate<{ senderId: { name: string } }>(PEOPLE);
    emitSocketEvent(
      [`user_${conversation.otherId}`, `user_${req.user!.id}`, `chat_${conversationId}`],
      'new_message',
      message.toJSON()
    );
    await notify(
      conversation.otherId,
      'chatMessage',
      { name: message.senderId.name, text: created.text.slice(0, 100) || (fileId ? '📷' : '📍') },
      { conversationId, requestId: conversation.request._id.toString() }
    );
    return ApiResponse.success(res, 'Message sent', message, 201);
  }

  /** The newest message of every conversation, with the number of unread ones. */
  static async getMyConversations(req: AuthenticatedRequest, res: Response) {
    const me = new mongoose.Types.ObjectId(req.user!.id);
    const groups = await ChatMessageModel.aggregate([
      { $match: { $or: [{ senderId: me }, { receiverId: me }] } },
      { $sort: { _id: -1 } },
      {
        $group: {
          _id: '$conversationId',
          lastId: { $first: '$_id' },
          unread: { $sum: { $cond: [{ $and: [{ $eq: ['$receiverId', me] }, { $eq: ['$isRead', false] }] }, 1, 0] } },
        },
      },
      { $sort: { lastId: -1 } },
      { $limit: 100 },
    ]);
    const messages = await ChatMessageModel.find({ _id: { $in: groups.map((group) => group.lastId) } })
      .populate(PEOPLE)
      .sort({ _id: -1 });
    const unread = new Map(groups.map((group) => [group._id, group.unread]));
    const requests = await ServiceRequestModel.find({
      _id: { $in: messages.map((message) => message.conversationId.split('_')[1]).filter(mongoose.isValidObjectId) },
    })
      .select('requestNumber carModelName status')
      .lean();
    const byId = new Map(requests.map((request) => [request._id.toString(), request]));
    return ApiResponse.success(
      res,
      'Conversations',
      messages.map((message) => ({
        ...message.toJSON(),
        unread: unread.get(message.conversationId) || 0,
        request: byId.get(message.conversationId.split('_')[1]),
      }))
    );
  }
}
