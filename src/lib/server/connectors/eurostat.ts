import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3, iso2to3 } from "@/lib/shared/countries";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson, getText, memo } from "../http";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { buildIndex, guessCategory, searchIndex } from "./util";

const API = "https://ec.europa.eu/eurostat/api/dissemination";
const DOCS = "https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/api";
const LICENSE = "CC BY 4.0 (política de reutilização da Comissão Europeia)";

/** Countries Eurostat publishes national data for (EU27 + EFTA + candidates). ISO2 → Eurostat geo code. */
const EUROSTAT_GEO: Record<string, string> = {
  AT: "AT",
  BE: "BE",
  BG: "BG",
  HR: "HR",
  CY: "CY",
  CZ: "CZ",
  DK: "DK",
  EE: "EE",
  FI: "FI",
  FR: "FR",
  DE: "DE",
  GR: "EL",
  HU: "HU",
  IE: "IE",
  IT: "IT",
  LV: "LV",
  LT: "LT",
  LU: "LU",
  MT: "MT",
  NL: "NL",
  PL: "PL",
  PT: "PT",
  RO: "RO",
  SK: "SK",
  SI: "SI",
  ES: "ES",
  SE: "SE",
  IS: "IS",
  LI: "LI",
  NO: "NO",
  CH: "CH",
  ME: "ME",
  MK: "MK",
  AL: "AL",
  RS: "RS",
  TR: "TR",
  BA: "BA",
  UA: "UA",
  MD: "MD",
  GE: "GE",
};

function geoFor(iso3: string): string | undefined {
  const iso2 = countryByIso3(iso3)?.iso2;
  return iso2 ? EUROSTAT_GEO[iso2] : undefined;
}

export function eurostatCovers(iso3: string) {
  return !!geoFor(iso3);
}

function tocIndex() {
  return memo("eurostat:toc", 24 * 3600 * 1000, async () => {
    const tsv = await getText(`${API}/catalogue/toc/txt?lang=en`, { timeoutMs: 30000, ttlMs: 24 * 3600 * 1000 });
    const docs: { id: string; title: string; text: string; updated: string; start: string; end: string }[] = [];
    for (const line of tsv.split("\n").slice(1)) {
      const cols = line.split("\t").map((c) => c.replace(/^"|"$/g, "").trim());
      if (cols.length < 7 || (cols[2] !== "dataset" && cols[2] !== "table")) continue;
      docs.push({ id: cols[1], title: cols[0], text: cols[1], updated: cols[3], start: cols[5], end: cols[6] });
    }
    // de-duplicate codes appearing in several folders
    const uniq = [...new Map(docs.map((d) => [d.id, d])).values()];
    return buildIndex(uniq, ["updated", "start", "end"]);
  });
}

function dataUrl(dataset: string, params: string, geos: string[], from?: number, to?: number) {
  const g = geos.map((x) => `&geo=${x}`).join("");
  const t = `${from ? `&sinceTimePeriod=${from}` : ""}${to ? `&untilTimePeriod=${to}` : ""}`;
  return `${API}/statistics/1.0/data/${dataset}?${params}${g}${t}&lang=en`;
}

function browserUrl(dataset: string) {
  return `https://ec.europa.eu/eurostat/databrowser/view/${dataset}/default/table?lang=en`;
}

export const eurostat: Connector = {
  info: {
    id: "eurostat",
    name: "Eurostat · Statistics API",
    institution: "Eurostat (Comissão Europeia)",
    homepage: "https://ec.europa.eu/eurostat",
    docsUrl: DOCS,
    license: LICENSE,
    licenseUrl: "https://ec.europa.eu/eurostat/about-us/policies/copyright",
    commercialUse: "sim",
    auth: "none",
    cors: true,
    accessTypes: ["api", "catalog"],
    formats: ["JSON-stat", "CSV", "SDMX"],
    coverage: "UE-27, EFTA e países candidatos; milhares de conjuntos (catálogo TOC)",
    rateLimit: "Sem limite publicado; respostas muito grandes são processadas de forma assíncrona",
    notes: "Prévia automática para indicadores do catálogo curado; demais conjuntos aparecem como catálogo com link para o Data Browser.",
    enabled: true,
  },

  async search(ctx: SearchContext) {
    const covered = ctx.countries.filter(eurostatCovers);
    if (ctx.countries.length && !covered.length) return [];
    const out: DatasetResult[] = [];
    const seen = new Set<string>();
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const es = c?.sources.eurostat;
      if (!c || !es || seen.has(es.dataset)) continue;
      seen.add(es.dataset);
      out.push({
        id: `eurostat:${es.dataset}:${es.params}`,
        title: `${c.name} (Eurostat)`,
        description: es.label,
        source: "eurostat",
        sourceName: "Eurostat",
        institution: "Eurostat (Comissão Europeia)",
        code: es.dataset,
        countries: covered,
        formats: ["JSON-stat", "CSV", "SDMX"],
        unit: es.unit,
        license: LICENSE,
        accessType: "api",
        category: c.category,
        curated: true,
        concept: c.key,
        links: {
          source: browserUrl(es.dataset),
          api: dataUrl(
            es.dataset,
            es.params,
            covered.map((x) => geoFor(x)!),
          ),
          docs: DOCS,
        },
        series: { source: "eurostat", code: es.dataset, params: es.params },
        score: 75,
      });
    }
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.nameEn.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    if (q.trim()) {
      try {
        const idx = await tocIndex();
        for (const h of searchIndex(idx, q, 8)) {
          if (seen.has(h.id)) continue;
          seen.add(h.id);
          const start = (h.start as string) || "";
          const end = (h.end as string) || "";
          out.push({
            id: `eurostat:${h.id}`,
            title: h.title as string,
            source: "eurostat",
            sourceName: "Eurostat",
            institution: "Eurostat (Comissão Europeia)",
            code: h.id,
            countries: covered,
            period: start && end ? `${start}–${end}` : undefined,
            lastUpdated: (h.updated as string) || undefined,
            formats: ["JSON-stat", "CSV", "SDMX"],
            license: LICENSE,
            accessType: "catalog",
            category: guessCategory(h.title as string),
            links: { source: browserUrl(h.id), api: `${API}/statistics/1.0/data/${h.id}?lang=en`, docs: DOCS },
            score: h.score * 0.6,
          });
        }
      } catch (e) {
        if (!out.length) throw e;
      }
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const dataset = req.ref.code;
    const params = req.ref.params ?? "";
    if (!/^[a-z0-9_]+$/i.test(dataset) || !/^[A-Za-z0-9_=&\-]*$/.test(params)) throw new Error("Parâmetros Eurostat inválidos.");
    const geos = req.countries.map(geoFor).filter(Boolean) as string[];
    if (!geos.length) throw new Error("O Eurostat cobre apenas países europeus (UE, EFTA e candidatos).");
    const url = dataUrl(dataset, params, geos, req.from, req.to);
    const js = await getJson<{
      label: string;
      updated?: string;
      value: Record<string, number>;
      id: string[];
      size: number[];
      dimension: Record<string, { category: { index: Record<string, number>; label: Record<string, string> } }>;
    }>(url, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 });
    // JSON-stat 2.0: flatten using strides; we only need geo × time (other dims fixed to 1 by params)
    const strides = js.size.map((_, i) => js.size.slice(i + 1).reduce((a, b) => a * b, 1));
    const geoDim = js.id.indexOf("geo");
    const timeDim = js.id.indexOf("time");
    const geoIdx = js.dimension.geo.category.index;
    const timeIdx = js.dimension.time.category.index;
    const points: SeriesPoint[] = [];
    for (const [g, gi] of Object.entries(geoIdx)) {
      for (const [t, ti] of Object.entries(timeIdx)) {
        const flat = gi * strides[geoDim] + ti * strides[timeDim];
        const v = js.value[String(flat)];
        const iso2 = Object.entries(EUROSTAT_GEO).find(([, code]) => code === g)?.[0] ?? g;
        const iso3 = iso2to3(iso2) ?? g;
        points.push({ entity: iso3, entityName: countryByIso3(iso3)?.name ?? js.dimension.geo.category.label[g], period: t, value: v ?? null });
      }
    }
    points.sort((a, b) => a.period.localeCompare(b.period));
    const concept = CONCEPTS.find((c) => c.sources.eurostat?.dataset === dataset);
    const multi = js.size.some((s, i) => s > 1 && i !== geoDim && i !== timeDim);
    return {
      ref: req.ref,
      title: js.label,
      unit: concept?.sources.eurostat?.unit,
      source: "eurostat",
      sourceName: "Eurostat",
      points,
      requestUrl: url,
      links: { source: browserUrl(dataset), api: url, docs: DOCS },
      lastUpdated: js.updated?.slice(0, 10),
      license: LICENSE,
      notes: multi ? ["Atenção: o conjunto tem outras dimensões não fixadas; valores podem misturar recortes."] : [],
      frequency: "annual",
    };
  },

  async ping() {
    await getJson(`${API}/statistics/1.0/data/demo_pjan?geo=DE&sex=T&age=TOTAL&lastTimePeriod=1`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
