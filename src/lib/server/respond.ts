import "server-only";
import { describeError } from "./http";

/** JSON response with CDN-friendly caching (upstream data changes slowly). */
export function ok(data: unknown, maxAge = 600) {
  return Response.json(data, {
    headers: { "Cache-Control": `public, max-age=60, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 6}` },
  });
}

export function fail(e: unknown, status = 502) {
  return Response.json({ error: describeError(e) }, { status, headers: { "Cache-Control": "no-store" } });
}

export function badRequest(message: string) {
  return Response.json({ error: message }, { status: 400, headers: { "Cache-Control": "no-store" } });
}

export function list(v: string | null): string[] {
  return (v ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z0-9_]{2,8}$/.test(s));
}

export function year(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = parseInt(v, 10);
  return n >= 1700 && n <= 2200 ? n : undefined;
}
