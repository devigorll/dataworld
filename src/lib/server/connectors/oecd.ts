import "server-only";
import { CONCEPTS } from "@/data/catalog";
import type { DatasetResult } from "@/lib/shared/types";
import { getJson, memo } from "../http";
import type { Connector } from "./types";
import { buildIndex, guessCategory, searchIndex } from "./util";

const API = "https://sdmx.oecd.org/public/rest";
const DOCS = "https://www.oecd.org/en/data/insights/data-explainers/2024/09/api.html";

/** OECD member countries (ISO3) – used only to rank results, never to hide them. */
const OECD_MEMBERS = new Set(
  "AUS AUT BEL CAN CHL COL CRI CZE DNK EST FIN FRA DEU GRC HUN ISL IRL ISR ITA JPN KOR LVA LTU LUX MEX NLD NZL NOR POL PRT SVK SVN ESP SWE CHE TUR GBR USA".split(
    " ",
  ),
);

interface Dataflow {
  agencyID: string;
  id: string;
  version: string;
  name: string;
  isExternalReference?: boolean;
}

function flows() {
  return memo("oecd:dataflows", 24 * 3600 * 1000, async () => {
    const res = await getJson<{ data: { dataflows: Dataflow[] } }>(`${API}/dataflow/all?detail=allstubs`, {
      timeoutMs: 30000,
      ttlMs: 24 * 3600 * 1000,
      headers: { Accept: "application/vnd.sdmx.structure+json; charset=utf-8; version=1.0" },
    });
    const list = res.data.dataflows.filter((d) => !d.isExternalReference);
    const map = new Map(list.map((d) => [`${d.agencyID}:${d.id}`, d]));
    const index = buildIndex(list.map((d) => ({ id: `${d.agencyID}:${d.id}`, title: d.name, text: `${d.id} ${d.agencyID}` })));
    return { map, index };
  });
}

export const oecd: Connector = {
  info: {
    id: "oecd",
    name: "OECD Data Explorer · SDMX API",
    institution: "OCDE",
    homepage: "https://www.oecd.org/en/data.html",
    docsUrl: DOCS,
    license: "Termos e condições da OCDE (reutilização com atribuição; alguns conjuntos têm restrições)",
    licenseUrl: "https://www.oecd.org/en/about/terms-conditions.html",
    commercialUse: "verificar",
    auth: "none",
    cors: true,
    accessTypes: ["catalog"],
    formats: ["SDMX", "CSV", "JSON"],
    coverage: "38 países-membros e parceiros selecionados; ~1.500 dataflows",
    rateLimit: "Há limite de requisições por IP para a API de dados (valor não confirmado nesta pesquisa); uso conservador com cache",
    notes:
      "Integrado como catálogo de metadados (lista de dataflows SDMX). Consultas de dados exigem montar a chave de dimensões de cada dataflow, por isso o usuário é direcionado à estrutura e ao Data Explorer.",
    enabled: true,
  },

  async search(ctx) {
    const { map, index } = await flows();
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.nameEn.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    const relevant = !ctx.countries.length || ctx.countries.some((c) => OECD_MEMBERS.has(c));
    return searchIndex(index, q, Math.min(ctx.limit, 8)).map((h): DatasetResult => {
      const d = map.get(h.id)!;
      return {
        id: `oecd:${h.id}`,
        title: d.name,
        description: `Dataflow SDMX ${d.agencyID}/${d.id} v${d.version}`,
        source: "oecd",
        sourceName: "OECD Data Explorer",
        institution: "OCDE",
        code: `${d.agencyID},${d.id},${d.version}`,
        countries: ctx.countries.filter((c) => OECD_MEMBERS.has(c)),
        formats: ["SDMX", "CSV", "JSON"],
        license: "Termos da OCDE",
        accessType: "catalog",
        category: guessCategory(d.name),
        links: {
          source: "https://data-explorer.oecd.org/",
          api: `${API}/dataflow/${d.agencyID}/${d.id}/${d.version}?references=all`,
          docs: DOCS,
        },
        score: h.score * (relevant ? 0.6 : 0.3),
      };
    });
  },

  async ping() {
    await getJson(`${API}/dataflow/OECD.SDD.NAD/DSD_NAMAIN1@DF_QNA/latest`, {
      timeoutMs: 8000,
      ttlMs: 30_000,
      retries: 0,
      headers: { Accept: "application/vnd.sdmx.structure+json; charset=utf-8; version=1.0" },
    }).catch(async () => {
      await getJson(`${API}/dataflow/all?detail=allstubs`, {
        timeoutMs: 15000,
        ttlMs: 30_000,
        retries: 0,
        headers: { Accept: "application/vnd.sdmx.structure+json; charset=utf-8; version=1.0" },
      });
    });
  },
};
