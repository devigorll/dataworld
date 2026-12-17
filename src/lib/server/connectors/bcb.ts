import "server-only";
import { upstreamQueryText } from "@/lib/shared/query";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { getJson } from "../http";
import { ckanSearch, ckanToResult } from "./ckan";
import type { Connector, SeriesRequest } from "./types";

const SITE = "https://dadosabertos.bcb.gov.br";
const SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs";
const DOCS = "https://dadosabertos.bcb.gov.br/dataset/sgs";
const CKAN_DOCS = "https://docs.ckan.org/en/latest/api/";

/** Extract the SGS series code from a CKAN resource URL, if any. */
function sgsCode(urls: string[]): string | undefined {
  for (const u of urls) {
    const m = u.match(/bcdata\.sgs\.(\d+)\//);
    if (m) return m[1];
  }
  return undefined;
}

function fmtDate(d: Date) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

export const bcb: Connector = {
  info: {
    id: "bcb",
    name: "Banco Central do Brasil · Dados Abertos (CKAN + SGS)",
    institution: "Banco Central do Brasil",
    homepage: SITE,
    docsUrl: DOCS,
    license: "ODbL (Open Data Commons Open Database License) — conforme metadados de cada conjunto",
    licenseUrl: "https://opendatacommons.org/licenses/odbl/",
    commercialUse: "sim",
    auth: "none",
    cors: false,
    accessTypes: ["catalog", "api"],
    formats: ["JSON", "CSV"],
    coverage: "Somente Brasil: séries temporais do SGS (juros, inflação, câmbio, atividade, crédito...) e demais conjuntos do BCB",
    rateLimit: "Sem limite publicado; séries diárias são limitadas a janelas de até 10 anos por consulta",
    notes: "O catálogo é um CKAN (package_search). Quando o conjunto aponta para a API SGS, a prévia consulta a série real.",
    enabled: true,
  },

  async search(ctx) {
    if (ctx.countries.length && !ctx.countries.includes("BRA")) return [];
    const q = upstreamQueryText(ctx.query, "pt");
    if (!q.trim()) return [];
    const res = await ckanSearch(SITE, q, Math.min(ctx.limit, 12));
    return res.results.map((pkg, i) => {
      const base = ckanToResult(pkg, {
        source: "bcb",
        sourceName: "BCB · Dados Abertos",
        institution: "Banco Central do Brasil",
        site: SITE,
        countries: ["BRA"],
        docs: CKAN_DOCS,
      });
      const code = sgsCode(pkg.resources.map((r) => r.url));
      const r: DatasetResult = { ...base, score: 40 - i };
      if (code) {
        r.accessType = "api";
        r.code = `SGS ${code}`;
        r.series = { source: "bcb", code };
        r.links = {
          ...r.links,
          api: `${SGS}.${code}/dados/ultimos/20?formato=json`,
          download: `${SGS}.${code}/dados?formato=csv`,
          docs: DOCS,
        };
        r.formats = ["JSON", "CSV"];
      }
      return r;
    });
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const code = req.ref.code;
    if (!/^\d+$/.test(code)) throw new Error("Código SGS inválido.");
    const now = new Date();
    const end = req.to ? new Date(req.to, 11, 31) : now;
    // SGS limits daily series to 10-year windows; default to the last 10 years.
    const startYear = req.from ?? end.getFullYear() - 10;
    const start = new Date(Math.max(startYear, end.getFullYear() - 10), 0, 1);
    const url = `${SGS}.${code}/dados?formato=json&dataInicial=${fmtDate(start)}&dataFinal=${fmtDate(end)}`;
    const rows = await getJson<{ data: string; valor: string }[]>(url, { timeoutMs: 20000, ttlMs: 3 * 3600 * 1000 });
    const points: SeriesPoint[] = rows.map((r) => {
      const [d, m, y] = r.data.split("/");
      const n = Number(r.valor);
      return { entity: "BRA", entityName: "Brasil", period: `${y}-${m}-${d}`, value: Number.isFinite(n) ? n : null };
    });
    // Determine frequency from spacing between observations
    let frequency: SeriesResponse["frequency"] = "other";
    if (points.length > 2) {
      const a = new Date(points[0].period).getTime();
      const b = new Date(points[1].period).getTime();
      const days = Math.abs(b - a) / 86400000;
      frequency = days <= 4 ? "daily" : days <= 32 ? "monthly" : days <= 93 ? "quarterly" : "annual";
    }
    let title = `Série SGS ${code}`;
    try {
      const pkg = await ckanSearch(SITE, `${code}`, 5);
      const hit = pkg.results.find((p) => p.name.startsWith(`${code}-`));
      if (hit) title = hit.title;
    } catch {
      /* optional */
    }
    return {
      ref: req.ref,
      title,
      source: "bcb",
      sourceName: "Banco Central do Brasil · SGS",
      points,
      requestUrl: url,
      links: { source: `https://www3.bcb.gov.br/sgspub/detalhes?ids=${code}`, api: url, download: `${SGS}.${code}/dados?formato=csv`, docs: DOCS },
      license: "ODbL",
      notes: [`Período consultado: ${fmtDate(start)} a ${fmtDate(end)} (janela máxima de 10 anos por requisição).`],
      frequency,
    };
  },

  async ping() {
    await getJson(`${SGS}.432/dados/ultimos/1?formato=json`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};
