import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { ENV } from './config/environment.js';
import { connectDatabase } from './config/database.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);

  // Setup Socket.io for Real-Time Car Service Tracking & Emergency SOS
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    logger.info(`[Socket.io] Client connected: ${socket.id}`);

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
