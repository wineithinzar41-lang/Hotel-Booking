import type { Request } from 'express';
import type { RequestAuth } from '../types/express';
import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

export interface AuditInput {
  actor?: { id: string; email: string; firstName?: string; lastName?: string } | RequestAuth | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  summary?: string | null;
  before?: unknown;
  after?: unknown;
  req?: Request;
}

const toJson = (value: unknown): Prisma.InputJsonValue | undefined => {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
};

/** Persist an audit log entry. Failures are logged but never break the business operation. */
export async function writeAuditLog(input: AuditInput): Promise<void> {
  try {
    const forwarded = input.req?.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || input.req?.ip || null;
    const userAgent = input.req?.headers['user-agent'] ?? null;
    const provided = input.actor ?? input.req?.auth ?? null;
    const actor = provided
      ? {
          id: 'userId' in provided ? provided.userId : provided.id,
          email: provided.email,
          firstName: provided.firstName,
          lastName: provided.lastName,
        }
      : null;

    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        actorName: actor ? `${actor.firstName ?? ''} ${actor.lastName ?? ''}`.trim() || null : null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        summary: input.summary ?? null,
        before: toJson(input.before),
        after: toJson(input.after),
        ip,
        userAgent,
      },
    });
  } catch (error) {
    console.error('[audit] failed to write audit log', error);
  }
}
