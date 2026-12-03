import { requirePageRole } from "@/lib/auth";
import PenggunaClient from "./PenggunaClient";

export const dynamic = "force-dynamic";

export default async function PenggunaPage() {
  await requirePageRole(["SUPER_ADMIN"]);
  return <PenggunaClient />;
}
