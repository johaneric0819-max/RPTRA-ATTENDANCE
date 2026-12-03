import { requirePageRole } from "@/lib/auth";
import CutiClient from "./CutiClient";

export const dynamic = "force-dynamic";

export default async function CutiPage() {
  const user = await requirePageRole(["PEGAWAI_PJLP"]);
  return <CutiClient user={user} />;
}
