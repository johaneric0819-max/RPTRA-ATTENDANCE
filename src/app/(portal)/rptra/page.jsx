import { requirePageRole } from "@/lib/auth";
import RptraClient from "./RptraClient";

export const dynamic = "force-dynamic";

export default async function RptraPage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  return <RptraClient user={user} />;
}
