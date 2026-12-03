import { NextResponse } from "next/server";
import { getCurrentUser, clearSessionCookie, revokeCurrentSession } from "@/lib/auth";
import { logActivity } from "@/lib/audit";
import { getClientMeta } from "@/lib/auth";

export async function POST(request) {
  const meta = getClientMeta(request);
  const user = await getCurrentUser();

  if (user) {
    await revokeCurrentSession();
    await logActivity({
      userId: user.id,
      username: user.username,
      action: "LOGOUT",
      category: "AUTH",
      severity: "INFO",
      description: `Logout — ${user.username}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
}
