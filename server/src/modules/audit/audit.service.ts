import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { addDays, parseDateOnly } from '../../lib/dates';
import { paginationMeta } from '../../lib/http';
import type { AuditLogsQuery } from './audit.schemas';

export async function listAuditLogs(query: AuditLogsQuery) {
  const page = Math.max(1, query.page);
  const limit = Math.min(100, Math.max(1, query.limit));
  const where: Prisma.AuditLogWhereInput = {
    ...(query.action ? { action: { startsWith: query.action } } : {}),
    ...(query.resourceType ? { resourceType: query.resourceType } : {}),
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: parseDateOnly(query.from) } : {}),
            ...(query.to ? { lt: addDays(parseDateOnly(query.to), 1) } : {}),
          },
        }
      : {}),
    ...(query.search
      ? {
          OR: [
            { actorEmail: { contains: query.search, mode: 'insensitive' } },
            { actorName: { contains: query.search, mode: 'insensitive' } },
            { action: { contains: query.search, mode: 'insensitive' } },
            { resourceType: { contains: query.search, mode: 'insensitive' } },
            { resourceId: { contains: query.search, mode: 'insensitive' } },
            { summary: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const items = logs.map((log) => ({
    id: log.id,
    action: log.action,
    resourceType: log.resourceType,
    resourceId: log.resourceId,
    summary: log.summary,
    actor: {
      id: log.actorId,
      email: log.actorEmail ?? log.actor?.email ?? null,
      name: log.actorName ?? (log.actor ? `${log.actor.firstName} ${log.actor.lastName}`.trim() : null),
    },
    before: log.before,
    after: log.after,
    ip: log.ip,
    userAgent: log.userAgent,
    createdAt: log.createdAt,
  }));
  return { items, meta: paginationMeta(page, limit, total) };
}
