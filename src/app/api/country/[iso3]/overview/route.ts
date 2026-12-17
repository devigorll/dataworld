import type { NextRequest } from "next/server";
import { CATEGORIES } from "@/data/catalog";
import { getCategoryOverview } from "@/lib/server/country";
import { badRequest, fail, ok } from "@/lib/server/respond";
import type { CategoryId } from "@/lib/shared/types";

export async function GET(req: NextRequest, ctx: { params: Promise<{ iso3: string }> }) {
  const { iso3 } = await ctx.params;
  const category = req.nextUrl.searchParams.get("category") as CategoryId;
  if (!/^[A-Za-z]{3}$/.test(iso3)) return badRequest("Código ISO3 inválido.");
  if (!CATEGORIES.some((c) => c.id === category)) return badRequest("Categoria inválida.");
  try {
    return ok(await getCategoryOverview(iso3.toUpperCase(), category), 21600);
  } catch (e) {
    return fail(e);
  }
}
