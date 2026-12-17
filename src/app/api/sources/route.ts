import { allSourceInfo } from "@/lib/server/connectors/registry";
import { ok } from "@/lib/server/respond";

export async function GET() {
  return ok(allSourceInfo(), 3600);
}
