import { requirePageRole } from "@/lib/auth";
import AuditLogClient from "./AuditLogClient";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  await requirePageRole(["SUPER_ADMIN"]);
  return <AuditLogClient />;
}
