import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson, memo } from "../http";
import { toCsv } from "./csv";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { buildIndex, guessCategory, searchIndex, truncate } from "./util";

const API = "https://api.worldbank.org/v2";
const DOCS = "https://datahelpdesk.worldbank.org/knowledgebase/articles/889392";
const LICENSE = "CC BY 4.0";

interface WbIndicator {
  id: string;
  name: string;
  unit: string;
  source: { id: string; value: string };
  sourceNote: string;
  sourceOrganization: string;
  topics: { id?: string; value?: string }[];
}

type WbDataRow = {
  indicator: { id: string; value: string };
  country: { id: string; value: string };
  countryiso3code: string;
  date: string;
  value: number | null;
};

type WbPage<T> = [{ page: number; pages: number; total: number; lastupdated?: string; message?: unknown }, T[] | null];

/** Full list of World Development Indicators (≈1.500), cached for 24h. */
function wdiIndex() {
  return memo("wb:wdi-index", 24 * 3600 * 1000, async () => {
    const data = await getJson<WbPage<WbIndicator>>(`${API}/source/2/indicator?format=json&per_page=3000`, {
      timeoutMs: 30000,
      ttlMs: 24 * 3600 * 1000,
    });
    const list = data[1] ?? [];
    const docs = list.map((i) => ({
      id: i.id,
      title: i.name,
      text: `${i.id} ${i.sourceNote ?? ""} ${(i.topics ?? []).map((t) => t.value).join(" ")}`,
      note: i.sourceNote,
      org: i.sourceOrganization,
      topics: (i.topics ?? [])
        .map((t) => t.value)
        .filter(Boolean)
        .join(", "),
    }));
    return buildIndex(docs, ["note", "org", "topics"]);
  });
}

function links(code: string, countries: string[]) {
  const iso2 = countries.map((c) => countryByIso3(c)?.iso2).filter(Boolean) as string[];
  const loc = iso2.length ? `?locations=${iso2.join("-")}` : "";
  const apiCountries = countries.length ? countries.join(";") : "all";
  return {
    source: `https://data.worldbank.org/indicator/${encodeURIComponent(code)}${loc}`,
    api: `${API}/country/${apiCountries}/indicator/${encodeURIComponent(code)}?format=json&per_page=1000`,
    download: `${API}/en/indicator/${encodeURIComponent(code)}?downloadformat=csv`,
    docs: DOCS,
  };
}

function toResult(code: string, title: string, ctx: SearchContext, extra: Partial<DatasetResult> = {}): DatasetResult {
  return {
    id: `worldbank:${code}`,
    title,
    source: "worldbank",
    sourceName: "World Bank Open Data",
    institution: "Banco Mundial",
    code,
    countries: ctx.countries,
    formats: ["JSON", "XML", "CSV"],
    license: LICENSE,
    accessType: "api",
    links: links(code, ctx.countries),
    series: { source: "worldbank", code },
    ...extra,
  };
}

export const worldbank: Connector = {
  info: {
    id: "worldbank",
    name: "World Bank Open Data",
    institution: "Banco Mundial",
    homepage: "https://data.worldbank.org/",
    docsUrl: DOCS,
    license: "CC BY 4.0 (maioria dos indicadores WDI)",
    licenseUrl: "https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets",
    commercialUse: "sim",
    auth: "none",
    cors: true,
    accessTypes: ["api"],
    formats: ["JSON", "XML", "CSV"],
    coverage: "≈217 economias + agregados regionais; ~1.500 indicadores WDI; séries anuais desde 1960",
    rateLimit: "Sem limite publicado; respostas lentas ou HTTP 502 ocasionais (observado em teste)",
    notes: "Consulta por país (ISO2/ISO3, vários separados por ;) e por período (date=AAAA:AAAA).",
    enabled: true,
  },

  async search(ctx) {
    const out: DatasetResult[] = [];
    const seen = new Set<string>();
    // 1) curated concepts recognised in the query
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const code = c?.sources.worldbank;
      if (!c || !code || seen.has(code)) continue;
      seen.add(code);
      out.push(toResult(code, c.name, ctx, { category: c.category, curated: true, concept: c.key, description: c.nameEn, score: 100 }));
    }
    // 2) full-text over the live WDI list
    const text = ctx.query.text || (ctx.query.concepts.length ? "" : ctx.query.raw);
    const englishHint = ctx.query.concepts
      .map((k) => CONCEPTS.find((c) => c.key === k)?.nameEn.replace(/\(.*?\)/g, ""))
      .filter(Boolean)
      .join(" ");
    const q = [text, englishHint].filter(Boolean).join(" ").trim();
    if (q) {
      try {
        const idx = await wdiIndex();
        for (const h of searchIndex(idx, q, ctx.limit)) {
          if (seen.has(h.id)) continue;
          seen.add(h.id);
          out.push(
            toResult(h.id, h.title as string, ctx, {
              description: truncate(h.note as string),
              category: guessCategory(h.topics as string, h.title as string),
              score: h.score,
            }),
          );
        }
      } catch (e) {
        if (!out.length) throw e;
      }
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const code = req.ref.code;
    const countries = req.countries.length ? req.countries : ["WLD"];
    const date = req.from || req.to ? `&date=${req.from ?? 1960}:${req.to ?? new Date().getFullYear()}` : "";
    const base = `${API}/country/${countries.join(";")}/indicator/${encodeURIComponent(code)}?format=json&per_page=5000${date}`;
    const first = await getJson<WbPage<WbDataRow>>(base, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 });
    const meta = first[0] as WbPage<WbDataRow>[0] & { message?: { value: string }[] };
    if (meta?.message) {
      throw new Error((meta.message as { value: string }[])?.[0]?.value ?? "Indicador não encontrado no World Bank.");
    }
    let rows = first[1] ?? [];
    for (let p = 2; p <= Math.min(meta?.pages ?? 1, 10); p++) {
      const page = await getJson<WbPage<WbDataRow>>(`${base}&page=${p}`, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 });
      rows = rows.concat(page[1] ?? []);
    }
    const points: SeriesPoint[] = rows
      .map((r) => ({
        entity: r.countryiso3code || r.country.id,
        entityName: r.country.value,
        period: r.date,
        value: r.value,
      }))
      .sort((a, b) => a.period.localeCompare(b.period));
    let unit: string | undefined;
    let title = rows[0]?.indicator.value ?? code;
    try {
      const ind = await getJson<WbPage<WbIndicator>>(`${API}/indicator/${encodeURIComponent(code)}?format=json`, { ttlMs: 24 * 3600 * 1000 });
      const i = ind[1]?.[0];
      if (i) {
        title = i.name;
        unit = i.unit || undefined;
      }
    } catch {
      /* metadata is optional */
    }
    return {
      ref: req.ref,
      title,
      unit,
      source: "worldbank",
      sourceName: "World Bank Open Data",
      points,
      requestUrl: base,
      links: links(code, req.countries),
      lastUpdated: meta?.lastupdated,
      license: LICENSE,
      frequency: "annual",
    };
  },

  async download(ref) {
    const code = ref.code;
    if (!/^[A-Za-z0-9._]+$/.test(code)) throw new Error("Código World Bank inválido.");
    // All economies and aggregates, all years. Verified live (dez/2026): SP.POP.TOTL returns
    // 17.556 rows in a single page with per_page=20000.
    const base = `${API}/country/all/indicator/${encodeURIComponent(code)}?format=json&per_page=20000`;
    const opts = { timeoutMs: 45000, ttlMs: 6 * 3600 * 1000 };
    const first = await getJson<WbPage<WbDataRow>>(base, opts);
    const meta = first[0] as WbPage<WbDataRow>[0] & { message?: { value: string }[] };
    if (meta?.message) throw new Error(meta.message?.[0]?.value ?? "Indicador não encontrado no World Bank.");
    let rows = first[1] ?? [];
    for (let p = 2; p <= Math.min(meta?.pages ?? 1, 5); p++) {
      const page = await getJson<WbPage<WbDataRow>>(`${base}&page=${p}`, opts);
      rows = rows.concat(page[1] ?? []);
    }
    const out: (string | number | null)[][] = [["country_iso3", "country_name", "indicator_code", "indicator_name", "year", "value"]];
    for (const r of rows) out.push([r.countryiso3code || r.country.id, r.country.value, r.indicator.id, r.indicator.value, r.date, r.value]);
    return { filename: `worldbank_${code}.csv`, body: toCsv(out), upstreamUrl: base };
  },

  async ping() {
    await getJson(`${API}/topic?format=json`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
