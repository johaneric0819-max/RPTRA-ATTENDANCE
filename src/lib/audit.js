import prisma from "./prisma";

export async function logActivity({
  userId = null,
  username = null,
  action,
  category,
  severity = "INFO",
  description,
  ipAddress = null,
  userAgent = null,
  metadata = null,
}) {
  try {
    await prisma.activityLog.create({
      data: {
        userId,
        username,
        action,
        category,
        severity,
        description,
        ipAddress,
        userAgent,
        metadata: metadata || undefined,
      },
    });
  } catch (err) {
    console.error("[AuditLog Error]", err?.message || err);
  }
}
