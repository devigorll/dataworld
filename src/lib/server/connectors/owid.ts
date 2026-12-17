import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import { upstreamQueryText } from "@/lib/shared/query";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson, getText, UpstreamError } from "../http";
import { parseCsv } from "./csv";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { guessCategory, truncate } from "./util";

const SITE = "https://ourworldindata.org";
const DOCS = "https://docs.owid.io/projects/etl/api/chart-api/";

interface OwidSearchHit {
  title: string;
  slug: string;
  subtitle?: string;
  variantName?: string;
  source?: string;
  type: "chart" | "explorerView" | "multiDimView";
  url: string;
  updatedAt?: string;
  availableEntities?: string[];
}

interface OwidMetadata {
  chart?: { title?: string; subtitle?: string; citation?: string; originalChartUrl?: string };
  columns?: Record<
    string,
    {
      titleShort?: string;
      titleLong?: string;
      unit?: string;
      shortUnit?: string;
      lastUpdated?: string;
      nextUpdate?: string;
      citationShort?: string;
      timespan?: string;
      shortName?: string;
      type?: string;
    }
  >;
  dateDownloaded?: string;
}

function countryParam(countries: string[]) {
  return countries.length ? `country=${countries.map((c) => "~" + c).join("")}` : "";
}

function links(slug: string, countries: string[]) {
  const cp = countryParam(countries);
  return {
    source: `${SITE}/grapher/${slug}${cp ? "?" + cp : ""}`,
    api: `${SITE}/grapher/${slug}.csv?useColumnShortNames=true${cp ? "&csvType=filtered&" + cp : ""}`,
    download: `${SITE}/grapher/${slug}.zip`,
    docs: DOCS,
  };
}

function baseResult(slug: string, title: string, ctx: SearchContext, extra: Partial<DatasetResult>): DatasetResult {
  return {
    id: `owid:${slug}`,
    title,
    source: "owid",
    sourceName: "Our World in Data",
    institution: "Our World in Data (Univ. de Oxford / Global Change Data Lab)",
    code: slug,
    countries: ctx.countries,
    formats: ["CSV", "JSON", "ZIP"],
    license: "CC BY 4.0 (gráficos e dados processados pela OWID; dados de terceiros podem ter licença própria)",
    accessType: "api",
    links: links(slug, ctx.countries),
    series: { source: "owid", code: slug },
    ...extra,
  };
}

export const owid: Connector = {
  info: {
    id: "owid",
    name: "Our World in Data",
    institution: "Global Change Data Lab / Univ. de Oxford",
    homepage: SITE,
    docsUrl: DOCS,
    license: "CC BY 4.0 (exceto dados de terceiros com licença própria; CSV retorna 403 quando não redistribuível)",
    licenseUrl: "https://ourworldindata.org/faqs#can-i-use-or-reproduce-your-data",
    commercialUse: "sim",
    auth: "none",
    cors: true,
    accessTypes: ["api"],
    formats: ["CSV", "JSON", "ZIP"],
    coverage: "Milhares de gráficos com séries por país (ISO3), muitas desde o século XIX",
    rateLimit: "Sem limite publicado",
    notes: "Chart API (CSV/metadata por slug) + Search API (v0.1.0). Filtro por país: country=~BRA~ARG com csvType=filtered.",
    enabled: true,
  },

  async search(ctx) {
    const out: DatasetResult[] = [];
    const seen = new Set<string>();
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const slug = c?.sources.owid;
      if (!c || !slug || seen.has(slug)) continue;
      seen.add(slug);
      out.push(baseResult(slug, c.name, ctx, { category: c.category, curated: true, concept: c.key, score: 95 }));
    }
    const q = upstreamQueryText(ctx.query, "en");
    if (!q.trim()) return out;
    const url = `${SITE}/api/search?q=${encodeURIComponent(q)}&type=charts&hitsPerPage=${Math.min(ctx.limit, 20)}`;
    try {
      const res = await getJson<{ results: OwidSearchHit[] }>(url, { timeoutMs: 12000, ttlMs: 6 * 3600 * 1000 });
      res.results.forEach((h, i) => {
        if (seen.has(h.slug)) return;
        seen.add(h.slug);
        const title = h.variantName ? `${h.title} (${h.variantName})` : h.title;
        if (h.type !== "chart") {
          // Explorer / multi-dimensional views have no simple CSV endpoint: present as catalog entry.
          out.push({
            ...baseResult(h.slug, title, ctx, {}),
            id: `owid:view:${h.slug}:${i}`,
            accessType: "catalog",
            series: undefined,
            formats: ["HTML"],
            links: { source: h.url, docs: DOCS },
            description: truncate(h.subtitle),
            category: guessCategory(h.title, h.subtitle),
            lastUpdated: h.updatedAt?.slice(0, 10),
            score: 50 - i,
          });
          return;
        }
        out.push(
          baseResult(h.slug, title, ctx, {
            description: truncate(h.subtitle) ?? (h.source ? `Fonte: ${h.source}` : undefined),
            category: guessCategory(h.title, h.subtitle),
            lastUpdated: h.updatedAt?.slice(0, 10),
            score: 60 - i,
          }),
        );
      });
    } catch (e) {
      if (!out.length) throw e;
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const slug = req.ref.code;
    if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Slug OWID inválido.");
    const cp = countryParam(req.countries);
    const time = req.from || req.to ? `&time=${req.from ?? "earliest"}..${req.to ?? "latest"}` : "";
    const csvUrl = `${SITE}/grapher/${slug}.csv?useColumnShortNames=true${cp ? "&csvType=filtered&" + cp : ""}${time}`;
    const [csv, meta] = await Promise.all([
      getText(csvUrl, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 }),
      getJson<OwidMetadata>(`${SITE}/grapher/${slug}.metadata.json`, { timeoutMs: 12000, ttlMs: 12 * 3600 * 1000 }).catch(() => undefined),
    ]);
    const rows = parseCsv(csv);
    const header = rows[0] ?? [];
    const iEntity = header.indexOf("entity");
    const iCode = header.indexOf("code");
    const iYear = header.findIndex((h) => h === "year" || h === "day");
    // Metadata columns are keyed by title; CSV headers use `shortName` (useColumnShortNames=true).
    const metaByShort = new Map(Object.values(meta?.columns ?? {}).map((c) => [c.shortName, c]));
    const valueCols = header.map((h, i) => ({ h, i })).filter(({ i }) => i !== iEntity && i !== iCode && i !== iYear);
    const vc = valueCols.find(({ h }) => metaByShort.has(h) && !/region/i.test(h)) ?? valueCols.find(({ h }) => !/region/i.test(h)) ?? valueCols[0];
    if (!vc) throw new Error("CSV da OWID sem coluna de valores.");
    const wanted = new Set(req.countries);
    const points: SeriesPoint[] = [];
    for (const r of rows.slice(1)) {
      const code = r[iCode] || r[iEntity];
      if (wanted.size && !wanted.has(code)) continue;
      const v = r[vc.i];
      points.push({ entity: code, entityName: r[iEntity], period: r[iYear], value: v === "" || v === undefined ? null : Number(v) });
    }
    if (!wanted.size && points.length > 5000) {
      // without a country filter keep only "World" to avoid shipping huge tables
      const world = points.filter((p) => p.entity === "OWID_WRL");
      points.splice(0, points.length, ...world);
    }
    const col = metaByShort.get(vc.h);
    return {
      ref: req.ref,
      title: meta?.chart?.title ?? col?.titleShort ?? slug,
      unit: col?.unit || col?.shortUnit || undefined,
      source: "owid",
      sourceName: "Our World in Data",
      points,
      requestUrl: csvUrl,
      links: links(slug, req.countries),
      lastUpdated: col?.lastUpdated,
      license: "CC BY 4.0",
      notes: [
        col?.citationShort ? `Citação: ${col.citationShort}` : undefined,
        col?.timespan ? `Cobertura temporal declarada: ${col.timespan}` : undefined,
        req.countries.some((c) => !countryByIso3(c)) ? "Alguns códigos não são ISO3 reconhecidos." : undefined,
      ].filter(Boolean) as string[],
      frequency: iYear >= 0 && header[iYear] === "day" ? "daily" : "annual",
    };
  },

  async download(ref) {
    const slug = ref.code;
    if (!/^[a-z0-9-]+$/i.test(slug)) throw new Error("Slug OWID inválido.");
    // The chart's full CSV (all entities, all years), streamed through unchanged.
    const url = `${SITE}/grapher/${slug}.csv`;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { "User-Agent": "WorldDataHub/1.0 (+open-data explorer)", Accept: "text/csv" },
        signal: AbortSignal.timeout(60000),
        cache: "no-store",
      });
    } catch (e) {
      const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      throw new UpstreamError(timeout ? "Tempo limite excedido" : "Falha de rede", undefined, url, timeout ? "timeout" : "network");
    }
    if (res.status === 403) {
      throw new Error("A OWID não permite redistribuir os dados deste gráfico (dados de terceiros). Baixe-os na página da fonte original.");
    }
    if (!res.ok || !res.body) throw new UpstreamError(`HTTP ${res.status}`, res.status, url, "http");
    return { filename: `owid_${slug}.csv`, body: res.body, upstreamUrl: url };
  },

  async ping() {
    await getJson(`${SITE}/grapher/population.metadata.json`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
