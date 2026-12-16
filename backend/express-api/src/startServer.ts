import http from 'node:http';
import { AddressInfo } from 'node:net';
import { Server as SocketIOServer } from 'socket.io';
import { createApp, isAllowedOrigin } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { assertProductionConfig, ENV } from './config/environment.js';
import { AuthenticatedUser, can, verifyAccessToken } from './middlewares/auth.middleware.js';
import { ServiceRequestModel } from './models/serviceRequest.model.js';
import { startExpiryTimer } from './services/booking.service.js';
import { startReminderTimer } from './services/carHealth.service.js';
import { openConversation } from './services/chat.service.js';
import { registerSocketIO } from './services/notification.service.js';
import { logger } from './utils/logger.js';

function startSockets(httpServer: http.Server) {
  const io = new SocketIOServer(httpServer, {
    cors: { origin: (origin, done) => done(null, isAllowedOrigin(origin)) },
    maxHttpBufferSize: 10_000,
  });
  registerSocketIO(io);

  io.use((socket, next) => {
    verifyAccessToken(String(socket.handshake.auth?.token || ''))
      .then((user) => {
        socket.data.user = user;
        next();
      })
      .catch((error) => next(error));
  });

  // The sockets only deliver news. Every change goes through the API, which checks who may do what.
  io.on('connection', (socket) => {
    const user = socket.data.user as AuthenticatedUser;
    socket.join(`user_${user.id}`);
    if (user.role === 'MECHANIC') socket.join('mechanics_pool');
    if (can(user, 'requests.read')) socket.join('staff');

    socket.on('join_request', async (requestId: unknown) => {
      if (!/^[a-f\d]{24}$/.test(String(requestId))) return;
      const mine = await ServiceRequestModel.exists({
        _id: String(requestId),
        $or: [{ customerId: user.id }, { assignedMechanicId: user.id }],
      }).catch(() => null);
      if (mine || can(user, 'requests.read')) socket.join(`request_${requestId}`);
    });

    socket.on('join_chat', async (conversationId: unknown) => {
      try {
        const conversation = await openConversation(String(conversationId), user.id);
        socket.join(`chat_${conversation.id}`);
      } catch {
        // Not a conversation of this person
      }
    });
  });
  return io;
}

/** Starts the API; port 0 picks a free port, which the tests use. */
export async function startServer(port = ENV.PORT) {
  assertProductionConfig();
  await connectDatabase();
  const httpServer = http.createServer(createApp());
  const io = startSockets(httpServer);
  const expiryTimer = startExpiryTimer();
  const stopReminders = startReminderTimer();
  await new Promise<void>((resolve) => httpServer.listen(port, resolve));
  const actualPort = (httpServer.address() as AddressInfo).port;
  logger.info(`AutoAssist API: http://localhost:${actualPort}/api/v1/health`);

  return {
    url: `http://localhost:${actualPort}`,
    stop: async () => {
      clearInterval(expiryTimer);
      stopReminders();
      await io.close();
      await disconnectDatabase();
    },
  };
}
