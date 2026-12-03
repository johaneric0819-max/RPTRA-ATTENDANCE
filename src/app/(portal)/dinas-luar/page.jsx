import { requirePageRole } from "@/lib/auth";
import DinasLuarClient from "./DinasLuarClient";

export const dynamic = "force-dynamic";

export default async function DinasLuarPage() {
  const user = await requirePageRole(["PEGAWAI_PJLP"]);
  return <DinasLuarClient user={user} />;
}
