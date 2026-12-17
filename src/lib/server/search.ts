import "server-only";
import { parseQuery } from "@/lib/shared/query";
import type { DatasetResult, SearchFilters, SearchResponse, SourceSearchStatus } from "@/lib/shared/types";
import { describeError } from "./http";
import { CONNECTORS } from "./connectors/registry";
import { passesPeriod } from "./connectors/util";

const PER_SOURCE_TIMEOUT = 14000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

function count<T extends string | undefined>(items: T[]) {
  const out: Record<string, number> = {};
  for (const i of items) if (i) out[i] = (out[i] ?? 0) + 1;
  return out;
}

export async function searchAll(raw: string, filters: SearchFilters, limit = 12): Promise<SearchResponse> {
  const query = parseQuery(raw);
  if (filters.from === undefined && query.from) filters.from = query.from;
  if (filters.to === undefined && query.to) filters.to = query.to;
  const countries = [...new Set([...(filters.countries ?? []), ...query.countries])];

  const active = CONNECTORS.filter((c) => c.info.enabled && (!filters.sources?.length || filters.sources.includes(c.info.id)));
  const statuses: SourceSearchStatus[] = [];
  const all: DatasetResult[] = [];

  await Promise.all(
    active.map(async (c) => {
      const t0 = Date.now();
      try {
        const res = await withTimeout(c.search({ query, filters, countries, limit }), PER_SOURCE_TIMEOUT);
        all.push(...res);
        statuses.push({ source: c.info.id, ok: true, count: res.length, ms: Date.now() - t0 });
      } catch (e) {
        const msg = e instanceof Error && e.name === "TimeoutError" ? "A fonte demorou demais para responder (timeout)." : describeError(e);
        statuses.push({ source: c.info.id, ok: false, count: 0, ms: Date.now() - t0, error: msg });
      }
    }),
  );

  const facets = {
    sources: count(all.map((r) => r.source)),
    categories: count(all.map((r) => r.category)),
    access: count(all.map((r) => r.accessType)),
    formats: count(all.flatMap((r) => r.formats)),
  };

  const filtered = all.filter(
    (r) =>
      (!filters.category || r.category === filters.category) &&
      (!filters.access || r.accessType === filters.access) &&
      (!filters.format || r.formats.includes(filters.format)) &&
      passesPeriod(r.period, filters),
  );

  // Curated first, then by score; light interleaving keeps one source from flooding the top.
  filtered.sort((a, b) => Number(!!b.curated) - Number(!!a.curated) || (b.score ?? 0) - (a.score ?? 0));
  const perSource: Record<string, number> = {};
  const head: DatasetResult[] = [];
  const tail: DatasetResult[] = [];
  for (const r of filtered) {
    perSource[r.source] = (perSource[r.source] ?? 0) + 1;
    (r.curated || perSource[r.source] <= 4 ? head : tail).push(r);
  }

  statuses.sort((a, b) => active.findIndex((c) => c.info.id === a.source) - active.findIndex((c) => c.info.id === b.source));
  return { query: { ...query, countries }, results: [...head, ...tail], statuses, facets };
}
