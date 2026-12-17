import "server-only";
import { upstreamQueryText } from "@/lib/shared/query";
import type { DatasetResult, FileFormat } from "@/lib/shared/types";
import { getJson } from "../http";
import { normaliseFormat } from "./ckan";
import type { Connector } from "./types";
import { guessCategory, truncate } from "./util";

const API = "https://api.gsa.gov/technology/datagov/v4";
const DOCS = "https://resources.data.gov/catalog-api/";

/** Server-side only. Falls back to the public DEMO_KEY (30 req/h per IP). */
const KEY = process.env.DATAGOV_API_KEY || "DEMO_KEY";

interface DatagovHit {
  title: string;
  description?: string;
  identifier?: string;
  slug?: string;
  publisher?: string;
  organization?: { name?: string; slug?: string };
  last_harvested_date?: string;
  dcat?: {
    landingPage?: string;
    license?: string;
    modified?: string;
    temporal?: string;
    theme?: string[];
    keyword?: string[];
    publisher?: { name?: string };
    distribution?: { downloadURL?: string; accessURL?: string; mediaType?: string; format?: string; title?: string }[];
  };
}

export const datagov: Connector = {
  info: {
    id: "datagov-us",
    name: "Data.gov · Catalog API",
    institution: "Governo dos EUA (GSA)",
    homepage: "https://data.gov/",
    docsUrl: DOCS,
    license: "Varia por conjunto (muitos em domínio público dos EUA ou CC BY)",
    commercialUse: "verificar",
    auth: KEY === "DEMO_KEY" ? "key-optional" : "key-required",
    cors: false,
    accessTypes: ["catalog"],
    formats: ["CSV", "JSON", "XML", "XLSX", "ZIP", "HTML"],
    coverage: "Somente Estados Unidos (federal, estadual e municipal); ~300 mil conjuntos",
    rateLimit: KEY === "DEMO_KEY" ? "DEMO_KEY: 30 req/h e 50 req/dia por IP (configure DATAGOV_API_KEY: 1.000 req/h)" : "1.000 req/h por chave",
    notes: "A antiga API CKAN do catalog.data.gov respondeu 404 em teste; usamos a nova Catalog API v4 (metadados DCAT-US).",
    enabled: true,
  },

  async search(ctx) {
    if (ctx.countries.length && !ctx.countries.includes("USA")) return [];
    const q = upstreamQueryText(ctx.query, "en");
    if (!q.trim()) return [];
    const url = `${API}/search?q=${encodeURIComponent(q)}&per_page=${Math.min(ctx.limit, 10)}`;
    const res = await getJson<{ results: DatagovHit[] }>(url, {
      timeoutMs: 15000,
      ttlMs: 6 * 3600 * 1000,
      headers: { "X-Api-Key": KEY },
      cacheKey: `datagov:${q}:${ctx.limit}`,
      retries: 0,
    });
    return res.results.map((h, i): DatasetResult => {
      const dist = h.dcat?.distribution ?? [];
      const formats = [...new Set(dist.map((d) => normaliseFormat(d.format || d.mediaType?.split("/").pop())).filter(Boolean))] as FileFormat[];
      const download = dist.find((d) => d.downloadURL)?.downloadURL;
      return {
        id: `datagov-us:${h.slug ?? h.identifier ?? i}`,
        title: h.title,
        description: truncate(h.description),
        source: "datagov-us",
        sourceName: "Data.gov",
        institution: h.dcat?.publisher?.name ?? h.publisher ?? h.organization?.name ?? "Governo dos EUA",
        code: h.slug,
        countries: ["USA"],
        period: h.dcat?.temporal?.replace("/", "–"),
        formats: formats.length ? formats : ["Outro"],
        lastUpdated: (h.dcat?.modified ?? h.last_harvested_date)?.slice(0, 10),
        license: h.dcat?.license,
        accessType: "catalog",
        category: guessCategory(h.title, h.dcat?.theme?.join(" "), h.dcat?.keyword?.join(" ")),
        links: {
          source: h.slug ? `https://catalog.data.gov/dataset/${h.slug}` : h.dcat?.landingPage,
          download,
          docs: DOCS,
        },
        score: 30 - i,
      };
    });
  },
};
