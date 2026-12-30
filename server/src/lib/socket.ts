import type { Server as HttpServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { allowedOrigins } from '../config/env';
import { prisma } from './prisma';
import { verifyAccessToken } from './security';

let io: SocketServer | null = null;

interface SocketUser {
  id: string;
  userType: string;
}

export function initSocket(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: { origin: allowedOrigins, credentials: true },
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
      if (!token) return next(new Error('unauthorized'));
      const payload = verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isActive: true, deletedAt: true, userType: true },
      });
      if (!user || !user.isActive || user.deletedAt) return next(new Error('unauthorized'));
      (socket.data as { user: SocketUser }).user = { id: user.id, userType: user.userType };
      return next();
    } catch {
      return next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = (socket.data as { user: SocketUser }).user;
    void socket.join(`user:${user.id}`);
    if (user.userType === 'STAFF') void socket.join('staff');
  });

  return io;
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToStaff(event: string, payload: unknown): void {
  io?.to('staff').emit(event, payload);
}

export function closeSocket(): void {
  if (io) {
    io.close();
    io = null;
  }
}
