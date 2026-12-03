import { requirePageRole } from "@/lib/auth";
import MonitoringClient from "./MonitoringClient";

export const dynamic = "force-dynamic";

export default async function MonitoringPage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  return <MonitoringClient user={user} />;
}
