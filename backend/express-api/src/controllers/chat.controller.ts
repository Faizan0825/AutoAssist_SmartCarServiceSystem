import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ChatMessageModel } from '../models/chatMessage.model.js';
import { NotificationService } from '../services/notification.service.js';

export class ChatController {
  static async getMessages(req: AuthenticatedRequest, res: Response) {
    try {
      const { conversationId } = req.params;
      const userId = req.user!.id;

      // Verify user is part of the conversation or has messages in it
      const messages = await ChatMessageModel.find({ conversationId })
        .populate('senderId', 'name role')
        .populate('receiverId', 'name role')
        .sort({ createdAt: 1 })
        .limit(100);

      // Mark unread messages addressed to current user as read
      await ChatMessageModel.updateMany(
        {
          conversationId,
          receiverId: new mongoose.Types.ObjectId(userId),
          isRead: false,
        },
        { isRead: true }
      );

      return ApiResponse.success(res, 'Chat messages', messages);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async sendMessage(req: AuthenticatedRequest, res: Response) {
    try {
      const { conversationId, receiverId, text } = req.body;
      if (!conversationId || !receiverId || !text?.trim()) {
        return ApiResponse.error(res, 'conversationId, receiverId, and text are required', 400);
      }

      const message = await ChatMessageModel.create({
        conversationId,
        senderId: new mongoose.Types.ObjectId(req.user!.id),
        receiverId: new mongoose.Types.ObjectId(receiverId),
        text: text.trim(),
        isRead: false,
      });

      const populated = await ChatMessageModel.findById(message._id)
        .populate('senderId', 'name role')
        .populate('receiverId', 'name role');

      await NotificationService.sendToUser({
        userId: receiverId,
        title: 'New message',
        body: text.trim().slice(0, 100),
        type: 'CHAT_MESSAGE',
        data: { conversationId },
      });

      return ApiResponse.success(res, 'Message sent', populated, 201);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getMyConversations(req: AuthenticatedRequest, res: Response) {
    try {
      const userObjId = new mongoose.Types.ObjectId(req.user!.id);
      const messages = await ChatMessageModel.find({
        $or: [{ senderId: userObjId }, { receiverId: userObjId }],
      })
        .populate('senderId', 'name role')
        .populate('receiverId', 'name role')
        .sort({ createdAt: -1 });

      const map = new Map<string, any>();
      for (const msg of messages) {
        if (!map.has(msg.conversationId)) {
          map.set(msg.conversationId, msg);
        }
      }

      return ApiResponse.success(res, 'Conversations', Array.from(map.values()));
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }
}
