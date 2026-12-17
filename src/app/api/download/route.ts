import type { NextRequest } from "next/server";
import { getConnector } from "@/lib/server/connectors/registry";
import { badRequest, fail } from "@/lib/server/respond";

/**
 * GET /api/download?source=worldbank&code=SP.POP.TOTL
 * Full dataset as a CSV file, fetched by our server from the source's official API,
 * so users don't have to visit the source site to download it.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const connector = getConnector(sp.get("source") ?? "");
  if (!connector?.download) return badRequest("Esta fonte não oferece download de CSV pelo app.");
  const code = (sp.get("code") ?? "").slice(0, 120);
  if (!code) return badRequest("Informe o código do conjunto.");
  try {
    const file = await connector.download({ source: connector.info.id, code });
    const name = file.filename.replace(/[^\w.-]/g, "_");
    return new Response(file.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "public, max-age=300, s-maxage=21600, stale-while-revalidate=86400",
        "X-Upstream-Url": file.upstreamUrl,
      },
    });
  } catch (e) {
    return fail(e);
  }
}
