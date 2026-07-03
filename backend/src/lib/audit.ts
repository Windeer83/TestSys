import { prisma } from './prisma.js';

export async function writeAuditLog(input: {
  actor: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  detail?: unknown;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actor: input.actor,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        detail: input.detail === undefined ? undefined : input.detail as any,
      },
    });
  } catch (error) {
    console.warn('[audit] failed to write audit log', error);
  }
}
