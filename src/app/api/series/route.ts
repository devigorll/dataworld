import type { NextRequest } from "next/server";
import { getConnector } from "@/lib/server/connectors/registry";
import { badRequest, fail, list, ok, year } from "@/lib/server/respond";

/** GET /api/series?source=worldbank&code=SP.POP.TOTL&countries=BRA,ARG&from=2000&to=2023[&params=...] */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const source = sp.get("source") ?? "";
  const code = (sp.get("code") ?? "").slice(0, 120);
  const connector = getConnector(source);
  if (!connector?.series) return badRequest("Fonte sem consulta direta de dados.");
  if (!code) return badRequest("Informe o código do indicador.");
  const countries = list(sp.get("countries")).slice(0, 12);
  try {
    const res = await connector.series({
      ref: { source: connector.info.id, code, params: sp.get("params") ?? undefined },
      countries,
      from: year(sp.get("from")),
      to: year(sp.get("to")),
    });
    return ok(res, 3600);
  } catch (e) {
    return fail(e);
  }
}
