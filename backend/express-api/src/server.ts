import http from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { ENV } from './config/environment.js';
import { connectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';
import { registerSocketIO } from './services/notification.service.js';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);

  // Setup Socket.io for Real-Time Car Service Tracking, Chat & Emergency SOS
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });
  registerSocketIO(io);

  // Attach JWT user if provided in handshake auth
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
    if (token) {
      try {
        const decoded = jwt.verify(token, ENV.JWT_SECRET);
        socket.data.user = decoded;
      } catch {
        // Allow connection for public/booking listeners, or reject if strict
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    logger.info(`[Socket.io] Client connected: ${socket.id}`);

    if (socket.data.user?.id) {
      socket.join(`user_${socket.data.user.id}`);
      if (socket.data.user?.role === 'MECHANIC') {
        socket.join('mechanics_pool');
      }
    }

    // Join room for live bidding updates on a specific service request
    socket.on('join_request', (requestId: string) => {
      socket.join(`request_${requestId}`);
      logger.info(`Client ${socket.id} joined room request_${requestId}`);
    });

    // Join room for vehicle/booking real-time status updates
    socket.on('join_booking', (bookingId: string) => {
      socket.join(`booking_${bookingId}`);
      logger.info(`Client ${socket.id} joined room booking_${bookingId}`);
    });

    // Mechanic status update broadcast
    socket.on('update_stage', (data: { bookingId: string; stage: string; status: string }) => {
      io.to(`booking_${data.bookingId}`).emit('stage_changed', data);
      logger.info(`Broadcasted stage change for ${data.bookingId}: ${data.stage}`);
    });

    // Join chat conversation room
    socket.on('join_chat', (conversationId: string) => {
      socket.join(`chat_${conversationId}`);
      logger.info(`Client ${socket.id} joined chat_${conversationId}`);
    });

    // Broadcast chat message to room
    socket.on('send_message', (data: { conversationId: string; message: any }) => {
      io.to(`chat_${data.conversationId}`).emit('new_message', data.message);
    });

    socket.on('disconnect', () => {
      logger.info(`[Socket.io] Client disconnected: ${socket.id}`);
    });
  });

  httpServer.listen(ENV.PORT, () => {
    logger.info(`🚀 AutoAssist Express API running on http://localhost:${ENV.PORT}`);
    logger.info(`📡 Health Check available at http://localhost:${ENV.PORT}/api/v1/health`);
  });
}

bootstrap().catch((err) => {
  logger.error('Failed to start server:', err);
  process.exit(1);
});
