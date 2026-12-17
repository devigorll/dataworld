import { CONNECTORS } from "@/lib/server/connectors/registry";
import { describeError } from "@/lib/server/http";

/** Live health check of each upstream (used by the status monitor in the UI). */
export async function GET() {
  const results = await Promise.all(
    CONNECTORS.filter((c) => c.ping).map(async (c) => {
      const t0 = Date.now();
      try {
        await c.ping!();
        return { source: c.info.id, name: c.info.name, ok: true, ms: Date.now() - t0 };
      } catch (e) {
        return { source: c.info.id, name: c.info.name, ok: false, ms: Date.now() - t0, error: describeError(e) };
      }
    }),
  );
  return Response.json({ checkedAt: new Date().toISOString(), results }, { headers: { "Cache-Control": "public, max-age=30, s-maxage=60" } });
}
