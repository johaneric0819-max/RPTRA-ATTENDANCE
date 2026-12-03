import { requirePageRole } from "@/lib/auth";
import LaporanClient from "./LaporanClient";

export const dynamic = "force-dynamic";

export default async function LaporanPage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  return <LaporanClient user={user} />;
}
