import { prisma } from './prisma';
import { emitToStaff, emitToUser } from './socket';

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
}

export async function notifyUser(input: NotificationInput): Promise<void> {
  try {
    const notification = await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      },
    });
    emitToUser(input.userId, 'notification:new', notification);
  } catch (error) {
    console.error('[notify] failed to notify user', error);
  }
}

export interface StaffNotificationInput {
  type: string;
  title: string;
  message: string;
  link?: string;
  excludeUserId?: string;
}

/** Persist a notification for every active staff account and broadcast a realtime event. */
export async function notifyStaff(input: StaffNotificationInput): Promise<void> {
  try {
    const staff = await prisma.user.findMany({
      where: {
        userType: 'STAFF',
        isActive: true,
        deletedAt: null,
        ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
      },
      select: { id: true },
    });
    if (staff.length === 0) return;
    const data = staff.map((s) => ({
      userId: s.id,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
    }));
    await prisma.notification.createMany({ data });
    const payload = { type: input.type, title: input.title, message: input.message, link: input.link ?? null, createdAt: new Date().toISOString() };
    for (const s of staff) emitToUser(s.id, 'notification:new', payload);
    emitToStaff('admin:refresh', { type: input.type, link: input.link ?? null });
  } catch (error) {
    console.error('[notify] failed to notify staff', error);
  }
}
