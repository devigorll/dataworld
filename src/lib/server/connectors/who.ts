import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson, memo } from "../http";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { buildIndex, guessCategory, searchIndex } from "./util";

const API = "https://ghoapi.azureedge.net/api";
const DOCS = "https://www.who.int/data/gho/info/gho-odata-api";
const HOME = "https://www.who.int/data/gho";

interface GhoRow {
  SpatialDimType: string;
  SpatialDim: string;
  TimeDim: number;
  Dim1Type: string | null;
  Dim1: string | null;
  Dim2: string | null;
  NumericValue: number | null;
  Value: string;
  Date?: string;
}

function indicators() {
  return memo("who:indicators", 24 * 3600 * 1000, async () => {
    const res = await getJson<{ value: { IndicatorCode: string; IndicatorName: string }[] }>(`${API}/Indicator`, {
      timeoutMs: 20000,
      ttlMs: 24 * 3600 * 1000,
    });
    const map = new Map(res.value.map((v) => [v.IndicatorCode, v.IndicatorName]));
    const index = buildIndex(res.value.map((v) => ({ id: v.IndicatorCode, title: v.IndicatorName, text: v.IndicatorCode })));
    return { map, index };
  });
}

function countryFilter(countries: string[]) {
  if (!countries.length) return "";
  return "(" + countries.map((c) => `SpatialDim eq '${c.replace(/[^A-Z]/g, "")}'`).join(" or ") + ")";
}

function dataUrl(code: string, countries: string[], extra?: string) {
  const filters = [countryFilter(countries), extra].filter(Boolean).join(" and ");
  return `${API}/${encodeURIComponent(code)}${filters ? "?$filter=" + encodeURIComponent(filters) : ""}`;
}

function result(code: string, name: string, ctx: SearchContext, extra: Partial<DatasetResult>): DatasetResult {
  return {
    id: `who:${code}`,
    title: name,
    source: "who",
    sourceName: "WHO Global Health Observatory",
    institution: "Organização Mundial da Saúde (OMS)",
    code,
    countries: ctx.countries,
    formats: ["JSON"],
    license: "Política de dados da OMS (atribuição; uso comercial requer verificação)",
    accessType: "api",
    links: { source: HOME, api: dataUrl(code, ctx.countries), docs: DOCS },
    series: { source: "who", code },
    category: "health",
    ...extra,
  };
}

export const who: Connector = {
  info: {
    id: "who",
    name: "WHO GHO OData API",
    institution: "Organização Mundial da Saúde",
    homepage: HOME,
    docsUrl: DOCS,
    license: "Política de dados da OMS — atribuição obrigatória; verificar termos para uso comercial",
    licenseUrl: "https://www.who.int/about/policies/publishing/data-policy",
    commercialUse: "verificar",
    auth: "none",
    cors: false,
    accessTypes: ["api"],
    formats: ["JSON"],
    coverage: "≈3.100 indicadores de saúde para os 194 Estados-membros, com recortes por sexo/idade/região",
    rateLimit: "Sem limite publicado",
    notes: "OData v4 ($filter por SpatialDim/Dim1/TimeDim). Sem CORS no navegador: consultado via servidor.",
    enabled: true,
  },

  async search(ctx) {
    const { map, index } = await indicators();
    const out: DatasetResult[] = [];
    const seen = new Set<string>();
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const code = c?.sources.who;
      if (!c || !code || seen.has(code)) continue;
      seen.add(code);
      out.push(
        result(code, map.get(code) ?? c.name, ctx, {
          category: c.category,
          curated: true,
          concept: c.key,
          score: 85,
          series: { source: "who", code, params: c.sources.whoFilter },
          links: { source: HOME, api: dataUrl(code, ctx.countries, c.sources.whoFilter), docs: DOCS },
        }),
      );
    }
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.nameEn.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    for (const h of searchIndex(index, q, ctx.limit)) {
      if (seen.has(h.id)) continue;
      seen.add(h.id);
      out.push(result(h.id, h.title as string, ctx, { category: guessCategory(h.title as string) ?? "health", score: h.score }));
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const code = req.ref.code;
    if (!/^[A-Za-z0-9_]+$/.test(code)) throw new Error("Código WHO inválido.");
    if (!req.countries.length) throw new Error("Selecione ao menos um país para consultar a OMS.");
    const extra = req.ref.params && /^[A-Za-z0-9_ ']+$/.test(req.ref.params) ? req.ref.params : undefined;
    const url = dataUrl(code, req.countries, extra);
    const res = await getJson<{ value: GhoRow[] }>(url, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 });
    let rows = res.value.filter((r) => r.SpatialDimType === "COUNTRY");
    const notes: string[] = [];
    // If the indicator is disaggregated, keep a single consistent slice.
    const dim1 = new Set(rows.map((r) => r.Dim1 ?? ""));
    if (dim1.size > 1) {
      const pick = dim1.has("SEX_BTSX") ? "SEX_BTSX" : [...dim1].sort()[0];
      rows = rows.filter((r) => (r.Dim1 ?? "") === pick);
      notes.push(`Indicador desagregado: exibindo apenas o recorte ${pick || "sem dimensão"} (${rows[0]?.Dim1Type ?? ""}).`);
    }
    const dim2 = new Set(rows.map((r) => r.Dim2 ?? ""));
    if (dim2.size > 1) {
      const pick = [...dim2].sort()[0];
      rows = rows.filter((r) => (r.Dim2 ?? "") === pick);
      notes.push(`Segunda dimensão filtrada para ${pick || "sem dimensão"}.`);
    }
    const points: SeriesPoint[] = rows
      .filter((r) => (!req.from || r.TimeDim >= req.from) && (!req.to || r.TimeDim <= req.to))
      .map((r) => ({
        entity: r.SpatialDim,
        entityName: countryByIso3(r.SpatialDim)?.name ?? r.SpatialDim,
        period: String(r.TimeDim),
        value: r.NumericValue,
      }))
      .sort((a, b) => a.period.localeCompare(b.period));
    let title = code;
    try {
      title = (await indicators()).map.get(code) ?? code;
    } catch {
      /* optional */
    }
    const last = rows
      .map((r) => r.Date)
      .filter(Boolean)
      .sort()
      .pop();
    return {
      ref: req.ref,
      title,
      source: "who",
      sourceName: "WHO Global Health Observatory",
      points,
      requestUrl: url,
      links: { source: HOME, api: url, docs: DOCS },
      lastUpdated: last?.slice(0, 10),
      license: "Política de dados da OMS",
      notes,
      frequency: "annual",
    };
  },

  async ping() {
    await getJson(`${API}/Dimension`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
