import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson, memo } from "../http";
import { toCsv } from "./csv";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { buildIndex, guessCategory, searchIndex, truncate } from "./util";

const API = "https://www.imf.org/external/datamapper/api/v1";
const DOCS = "https://www.imf.org/external/datamapper/api/help";

interface ImfIndicator {
  label: string;
  description?: string;
  source?: string;
  unit?: string;
  dataset?: string;
  "last-modified"?: string;
}

function indicators() {
  return memo("imf:indicators", 24 * 3600 * 1000, async () => {
    const res = await getJson<{ indicators: Record<string, ImfIndicator> }>(`${API}/indicators`, { timeoutMs: 15000, ttlMs: 24 * 3600 * 1000 });
    const entries = Object.entries(res.indicators).filter(([k, v]) => k && v?.label);
    const index = buildIndex(entries.map(([id, v]) => ({ id, title: v.label.trim(), text: `${id} ${v.description ?? ""} ${v.source ?? ""}` })));
    return { map: new Map(entries), index };
  });
}

function links(code: string, dataset: string | undefined, countries: string[]) {
  const ds = dataset || "WEO";
  return {
    source: `https://www.imf.org/external/datamapper/${encodeURIComponent(code)}@${ds}${countries.length ? "/" + countries.join("/") : ""}`,
    api: `${API}/${encodeURIComponent(code)}${countries.length ? "/" + countries.join("/") : ""}`,
    docs: DOCS,
  };
}

function result(code: string, ind: ImfIndicator | undefined, ctx: SearchContext, extra: Partial<DatasetResult>): DatasetResult {
  return {
    id: `imf:${code}`,
    title: ind?.label?.trim() ?? code,
    description: truncate(ind?.description),
    source: "imf",
    sourceName: "IMF DataMapper",
    institution: "Fundo Monetário Internacional (FMI)",
    code,
    countries: ctx.countries,
    formats: ["JSON"],
    unit: ind?.unit,
    lastUpdated: ind?.["last-modified"]?.slice(0, 10),
    license: "Termos de uso do FMI (uso com atribuição; ver termos)",
    accessType: "api",
    links: links(code, ind?.dataset, ctx.countries),
    series: { source: "imf", code },
    ...extra,
  };
}

export const imf: Connector = {
  info: {
    id: "imf",
    name: "IMF DataMapper API",
    institution: "Fundo Monetário Internacional",
    homepage: "https://www.imf.org/en/Data",
    docsUrl: DOCS,
    license: "Termos de copyright e uso do FMI — reutilização permitida com atribuição, verificar termos para uso comercial",
    licenseUrl: "https://www.imf.org/en/About/copyright-and-terms",
    commercialUse: "verificar",
    auth: "none",
    cors: false,
    accessTypes: ["api"],
    formats: ["JSON"],
    coverage: "≈130 indicadores (WEO, Fiscal Monitor e outros) para ~229 economias; inclui projeções",
    rateLimit: "Sem limite publicado",
    notes:
      "Sem CORS (consultado via servidor). Em teste, o filtro de país e de período no caminho/URL foi ignorado e a API retornou todos os países; o filtro é aplicado no servidor.",
    enabled: true,
  },

  async search(ctx) {
    const { map, index } = await indicators();
    const out: DatasetResult[] = [];
    const seen = new Set<string>();
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const code = c?.sources.imf;
      if (!c || !code || seen.has(code) || !map.has(code)) continue;
      seen.add(code);
      out.push(result(code, map.get(code), ctx, { category: c.category, curated: true, concept: c.key, score: 90 }));
    }
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.nameEn.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    for (const h of searchIndex(index, q, ctx.limit)) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      const ind = map.get(h.id);
      out.push(result(h.id, ind, ctx, { category: guessCategory(ind?.label, ind?.description) ?? "economy", score: h.score }));
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const code = req.ref.code;
    if (!/^[A-Za-z0-9_]+$/.test(code)) throw new Error("Código IMF inválido.");
    const url = `${API}/${code}`;
    const res = await getJson<{ values?: Record<string, Record<string, Record<string, number>>> }>(url, {
      timeoutMs: 20000,
      ttlMs: 6 * 3600 * 1000,
    });
    const byCountry = res.values?.[code] ?? {};
    const wanted = req.countries.length ? req.countries : Object.keys(byCountry).slice(0, 0);
    const points: SeriesPoint[] = [];
    for (const iso3 of wanted) {
      const series = byCountry[iso3];
      if (!series) continue;
      for (const [year, value] of Object.entries(series)) {
        const y = +year;
        if (req.from && y < req.from) continue;
        if (req.to && y > req.to) continue;
        points.push({ entity: iso3, entityName: countryByIso3(iso3)?.name ?? iso3, period: year, value: value ?? null });
      }
    }
    points.sort((a, b) => a.period.localeCompare(b.period));
    let ind: ImfIndicator | undefined;
    try {
      ind = (await indicators()).map.get(code);
    } catch {
      /* optional */
    }
    const thisYear = new Date().getFullYear();
    const hasFuture = points.some((p) => +p.period >= thisYear);
    return {
      ref: req.ref,
      title: ind?.label?.trim() ?? code,
      unit: ind?.unit,
      source: "imf",
      sourceName: "IMF DataMapper",
      points,
      requestUrl: url,
      links: links(code, ind?.dataset, req.countries),
      lastUpdated: ind?.["last-modified"]?.slice(0, 10),
      license: "Termos de uso do FMI",
      notes: [
        ind?.source ? `Publicação: ${ind.source}` : undefined,
        hasFuture ? `Valores a partir de ${thisYear} (e possivelmente anos recentes) são estimativas/projeções do FMI.` : undefined,
        !req.countries.length ? "Selecione ao menos um país para ver a série." : undefined,
      ].filter(Boolean) as string[],
      frequency: "annual",
    };
  },

  async download(ref) {
    const code = ref.code;
    if (!/^[A-Za-z0-9_]+$/.test(code)) throw new Error("Código IMF inválido.");
    // Same request as the preview: the DataMapper returns every economy for the indicator.
    const url = `${API}/${code}`;
    const res = await getJson<{ values?: Record<string, Record<string, Record<string, number | null>>> }>(url, {
      timeoutMs: 30000,
      ttlMs: 6 * 3600 * 1000,
    });
    const byCountry = res.values?.[code];
    if (!byCountry) throw new Error("O FMI não retornou valores para este indicador.");
    let label: string | undefined;
    try {
      label = (await indicators()).map.get(code)?.label?.trim();
    } catch {
      /* optional */
    }
    const out: (string | number | null)[][] = [["entity", "entity_name", "indicator_code", "indicator_name", "year", "value"]];
    for (const [entity, series] of Object.entries(byCountry)) {
      const name = countryByIso3(entity)?.name ?? entity;
      for (const [year, value] of Object.entries(series ?? {})) out.push([entity, name, code, label ?? code, year, value ?? null]);
    }
    return { filename: `imf_${code}.csv`, body: toCsv(out), upstreamUrl: url };
  },

  async ping() {
    await getJson(`${API}/groups`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
