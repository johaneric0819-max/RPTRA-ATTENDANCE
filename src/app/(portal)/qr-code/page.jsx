import { requirePageRole } from "@/lib/auth";
import QrCodeClient from "./QrCodeClient";

export const dynamic = "force-dynamic";

export default async function QrCodePage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA"]);
  return <QrCodeClient user={user} />;
}
