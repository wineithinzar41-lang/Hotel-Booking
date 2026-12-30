import type { Notification } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { notFound } from '../../lib/errors';
import type { NotificationsQuery } from './notifications.schemas';

export function serializeNotification(notification: Notification) {
  return {
    id: notification.id,
    type: notification.type,
    title: notification.title,
    message: notification.message,
    link: notification.link,
    isRead: notification.isRead,
    createdAt: notification.createdAt,
  };
}

export async function listMyNotifications(userId: string, query: NotificationsQuery) {
  const where = { userId, ...(query.unread === 'true' ? { isRead: false } : query.unread === 'false' ? { isRead: true } : {}) };
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: query.limit }),
    prisma.notification.count({ where: { userId, isRead: false } }),
  ]);
  return { items: items.map(serializeNotification), unreadCount };
}

export async function markRead(userId: string, notificationId: string) {
  const result = await prisma.notification.updateMany({ where: { id: notificationId, userId }, data: { isRead: true } });
  if (result.count === 0) throw notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
  return { id: notificationId, isRead: true };
}

export async function markAllRead(userId: string) {
  const result = await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  return { updated: result.count };
}
