import type { NextRequest } from "next/server";
import { getCountryProfile } from "@/lib/server/country";
import { badRequest, fail, ok } from "@/lib/server/respond";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ iso3: string }> }) {
  const { iso3 } = await ctx.params;
  if (!/^[A-Za-z]{3}$/.test(iso3)) return badRequest("Código ISO3 inválido.");
  try {
    return ok(await getCountryProfile(iso3.toUpperCase()), 86400);
  } catch (e) {
    return fail(e, 404);
  }
}
