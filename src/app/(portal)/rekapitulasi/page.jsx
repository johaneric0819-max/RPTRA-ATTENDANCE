import { requirePageRole } from "@/lib/auth";
import RekapitulasiClient from "./RekapitulasiClient";

export const dynamic = "force-dynamic";

export default async function RekapitulasiPage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  return <RekapitulasiClient user={user} />;
}
