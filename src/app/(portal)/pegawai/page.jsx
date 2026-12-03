import { requirePageRole } from "@/lib/auth";
import PegawaiClient from "./PegawaiClient";

export const dynamic = "force-dynamic";

export default async function PegawaiPage() {
  const user = await requirePageRole(["SUPER_ADMIN", "ADMIN_RPTRA", "KOORDINATOR_PJLP"]);
  return <PegawaiClient user={user} />;
}
