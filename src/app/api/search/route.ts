import type { NextRequest } from "next/server";
import { searchAll } from "@/lib/server/search";
import { badRequest, fail, list, ok, year } from "@/lib/server/respond";
import type { AccessType, CategoryId, FileFormat, SourceId } from "@/lib/shared/types";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").slice(0, 200);
  const countries = list(sp.get("countries"));
  if (!q.trim() && !countries.length) return badRequest("Informe um termo de busca.");
  try {
    const res = await searchAll(
      q,
      {
        countries,
        category: (sp.get("category") as CategoryId) || undefined,
        sources: (sp.get("sources")?.split(",").filter(Boolean) as SourceId[]) || undefined,
        access: (sp.get("access") as AccessType) || undefined,
        format: (sp.get("format") as FileFormat) || undefined,
        from: year(sp.get("from")),
        to: year(sp.get("to")),
      },
      Math.min(Number(sp.get("limit")) || 12, 30),
    );
    return ok(res, 900);
  } catch (e) {
    return fail(e, 500);
  }
}
