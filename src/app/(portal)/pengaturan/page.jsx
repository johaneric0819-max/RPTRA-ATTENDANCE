import { requirePageRole } from "@/lib/auth";
import PengaturanClient from "./PengaturanClient";

export const dynamic = "force-dynamic";

export default async function PengaturanPage() {
  await requirePageRole(["SUPER_ADMIN"]);
  return <PengaturanClient />;
}
