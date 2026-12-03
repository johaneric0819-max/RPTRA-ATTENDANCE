import { requirePageRole } from "@/lib/auth";
import TelegramClient from "./TelegramClient";

export const dynamic = "force-dynamic";

export default async function TelegramPage() {
  await requirePageRole(["SUPER_ADMIN"]);
  return <TelegramClient />;
}
