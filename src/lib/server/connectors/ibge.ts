import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import type { DatasetResult, SeriesPoint, SeriesResponse } from "@/lib/shared/types";
import { describeError, getJson, memo } from "../http";
import type { Connector, SearchContext, SeriesRequest } from "./types";
import { buildIndex, guessCategory, searchIndex } from "./util";

const API = "https://servicodados.ibge.gov.br/api";
const PAISES_DOCS = "https://servicodados.ibge.gov.br/api/docs/paises";
const SIDRA_DOCS = "https://servicodados.ibge.gov.br/api/docs/agregados?versao=3";
const LICENSE = "Dados públicos do IBGE — reprodução permitida com citação da fonte";

/* ------------------------------------------------------------------ */
/* IBGE "Países": ~34 indicadores internacionais para todos os países  */
/* ------------------------------------------------------------------ */

interface IbgeIndicator {
  id: number;
  indicador: string;
  unidade?: { id: string; multiplicador?: number };
}

/** IBGE reports a unit multiplier (e.g. m³ × 1.000.000.000); keep it visible in the unit label. */
function unitLabel(u?: { id: string; multiplicador?: number }) {
  if (!u?.id) return undefined;
  return u.multiplicador && u.multiplicador > 1 ? `${u.id} (× ${u.multiplicador.toLocaleString("pt-BR")})` : u.id;
}

interface IbgeIndicatorData extends IbgeIndicator {
  series: { pais: { id: string; nome: string }; serie: Record<string, string | null>[] }[];
}

export function ibgeIndicators() {
  return memo("ibge:paises-indicadores", 24 * 3600 * 1000, async () => {
    const list = await getJson<IbgeIndicator[]>(`${API}/v1/paises/indicadores/`, { timeoutMs: 15000, ttlMs: 24 * 3600 * 1000 });
    return list;
  });
}

function paisesResult(ind: IbgeIndicator, ctx: SearchContext, extra: Partial<DatasetResult>): DatasetResult {
  const iso2 = ctx.countries.map((c) => countryByIso3(c)?.iso2).filter(Boolean) as string[];
  const api = `${API}/v1/paises/${iso2.length ? iso2.join("|") : "{ISO2}"}/indicadores/${ind.id}`;
  const [group, name] = ind.indicador.includes(" - ") ? ind.indicador.split(" - ", 2) : ["", ind.indicador];
  return {
    id: `ibge:${ind.id}`,
    title: name,
    description: group ? `IBGE Países · ${group}` : "IBGE Países",
    source: "ibge",
    sourceName: "IBGE · API de Países",
    institution: "Instituto Brasileiro de Geografia e Estatística (IBGE)",
    code: String(ind.id),
    countries: ctx.countries,
    formats: ["JSON"],
    unit: unitLabel(ind.unidade),
    license: LICENSE,
    accessType: "api",
    links: { source: "https://paises.ibge.gov.br/", api, docs: PAISES_DOCS },
    series: { source: "ibge", code: String(ind.id) },
    category: guessCategory(group, name),
    ...extra,
  };
}

export const ibge: Connector = {
  info: {
    id: "ibge",
    name: "IBGE · API de Países",
    institution: "IBGE",
    homepage: "https://paises.ibge.gov.br/",
    docsUrl: PAISES_DOCS,
    license: LICENSE,
    licenseUrl: "https://www.ibge.gov.br/acesso-informacao/institucional/termos-de-uso.html",
    commercialUse: "verificar",
    auth: "none",
    cors: true,
    accessTypes: ["api"],
    formats: ["JSON"],
    coverage: "Todos os países (nomes em português); ~34 indicadores compilados de organismos internacionais",
    rateLimit: "Sem limite publicado",
    notes: "Também fornece o perfil do país (capital, área, moedas, línguas, histórico) usado no painel.",
    enabled: true,
  },

  async search(ctx) {
    const list = await ibgeIndicators();
    const byId = new Map(list.map((i) => [i.id, i]));
    const out: DatasetResult[] = [];
    const seen = new Set<number>();
    for (const key of ctx.query.concepts) {
      const c = CONCEPTS.find((x) => x.key === key);
      const id = c?.sources.ibge;
      if (!c || !id || seen.has(id) || !byId.has(id)) continue;
      seen.add(id);
      out.push(paisesResult(byId.get(id)!, ctx, { category: c.category, curated: true, concept: c.key, score: 80 }));
    }
    const idx = buildIndex(list.map((i) => ({ id: String(i.id), title: i.indicador })));
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.name.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    for (const h of searchIndex(idx, q, 6)) {
      const id = +h.id;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(paisesResult(byId.get(id)!, ctx, { score: h.score * 0.8 }));
    }
    return out.slice(0, ctx.limit);
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const id = req.ref.code;
    if (!/^\d+$/.test(id)) throw new Error("Indicador IBGE inválido.");
    if (!req.countries.length) throw new Error("Selecione ao menos um país.");
    const pairs = req.countries.map((iso3) => ({ iso3, iso2: countryByIso3(iso3)?.iso2 })).filter((p) => p.iso2);
    const urls = pairs.map((p) => `${API}/v1/paises/${p.iso2}/indicadores/${id}`);
    if (!pairs.length) throw new Error("Nenhum dos países selecionados é reconhecido pelo IBGE.");
    // One request per country: a single failing country must not hide the others' data
    const settled = await Promise.allSettled(urls.map((u) => getJson<IbgeIndicatorData[]>(u, { timeoutMs: 15000, ttlMs: 12 * 3600 * 1000 })));
    const failed = settled.flatMap((r, i) => (r.status === "rejected" ? [{ iso3: pairs[i].iso3, reason: r.reason }] : []));
    if (failed.length === settled.length) throw failed[0].reason;
    const points: SeriesPoint[] = [];
    let meta: IbgeIndicatorData | undefined;
    settled.forEach((res, i) => {
      if (res.status !== "fulfilled") return;
      const d = res.value[0];
      if (!d) return;
      meta = meta ?? d;
      for (const s of d.series ?? []) {
        for (const obj of s.serie ?? []) {
          for (const [period, raw] of Object.entries(obj)) {
            if (!/^\d{4}(-\d{4})?$/.test(period)) continue;
            const v = raw === null || raw === undefined || raw === "" || raw === "-" ? null : Number(String(raw).replace(",", "."));
            // Multi-year windows ("2015-2020") are only kept when they carry a value.
            if (period.includes("-") && (v === null || Number.isNaN(v))) continue;
            points.push({ entity: pairs[i].iso3, entityName: s.pais.nome, period, value: Number.isNaN(v as number) ? null : v });
          }
        }
      }
    });
    points.sort((a, b) => a.period.localeCompare(b.period));
    const filtered = points.filter((p) => (!req.from || +p.period.slice(0, 4) >= req.from) && (!req.to || +p.period.slice(0, 4) <= req.to));
    return {
      ref: req.ref,
      title: meta?.indicador ?? `Indicador ${id}`,
      unit: unitLabel(meta?.unidade),
      source: "ibge",
      sourceName: "IBGE · API de Países",
      points: filtered,
      requestUrl: urls[0] ?? `${API}/v1/paises/indicadores/${id}`,
      links: { source: "https://paises.ibge.gov.br/", api: urls[0], docs: PAISES_DOCS },
      license: LICENSE,
      notes: [
        'O IBGE compila estes indicadores a partir de organismos internacionais; alguns períodos são agregados (ex.: "2015-2020") e foram ordenados pelo ano inicial.',
        ...failed.map((f) => `${countryByIso3(f.iso3)?.name ?? f.iso3}: dados indisponíveis no IBGE (${describeError(f.reason)})`),
      ],
      frequency: "annual",
    };
  },

  async ping() {
    await getJson(`${API}/v1/paises/indicadores/`, { timeoutMs: 8000, ttlMs: 30_000, retries: 0 });
  },
};

/* ------------------------------------------------------------------ */
/* IBGE SIDRA (Agregados v3): ~9.500 tabelas de pesquisas brasileiras  */
/* ------------------------------------------------------------------ */

interface SidraSurvey {
  id: string;
  nome: string;
  agregados: { id: string; nome: string }[];
}

interface SidraMeta {
  id: number;
  nome: string;
  URL: string;
  pesquisa: string;
  assunto: string;
  periodicidade: { frequencia: string; inicio: number; fim: number };
  nivelTerritorial: { Administrativo: string[]; Especial: string[]; IBGE: string[] };
  variaveis: { id: number; nome: string; unidade: string }[];
  classificacoes: { id: number; nome: string; categorias: { id: number; nome: string; nivel: number }[] }[];
}

function sidraIndex() {
  return memo("ibge:sidra-index", 24 * 3600 * 1000, async () => {
    const surveys = await getJson<SidraSurvey[]>(`${API}/v3/agregados`, { timeoutMs: 30000, ttlMs: 24 * 3600 * 1000 });
    const docs = surveys.flatMap((s) => s.agregados.map((a) => ({ id: a.id, title: a.nome, text: s.nome, survey: s.nome })));
    return buildIndex(docs, ["survey"]);
  });
}

function sidraMeta(id: string) {
  return getJson<SidraMeta>(`${API}/v3/agregados/${id}/metadados`, { timeoutMs: 15000, ttlMs: 24 * 3600 * 1000 });
}

export const ibgeSidra: Connector = {
  info: {
    id: "ibge-sidra",
    name: "IBGE · SIDRA (API de Agregados v3)",
    institution: "IBGE",
    homepage: "https://sidra.ibge.gov.br/",
    docsUrl: SIDRA_DOCS,
    license: LICENSE,
    licenseUrl: "https://www.ibge.gov.br/acesso-informacao/institucional/termos-de-uso.html",
    commercialUse: "verificar",
    auth: "none",
    cors: true,
    accessTypes: ["api"],
    formats: ["JSON"],
    coverage: "Somente Brasil (Brasil, regiões, UFs, municípios); ~9.500 tabelas de ~70 pesquisas (Censo, PNAD, PIB, IPCA, agro...)",
    rateLimit: "Sem limite publicado; tabelas grandes podem exigir filtros",
    notes: "A prévia usa o nível Brasil (N1), a primeira variável e as categorias padrão; para recortes, use a tabela no SIDRA.",
    enabled: true,
  },

  async search(ctx) {
    if (ctx.countries.length && !ctx.countries.includes("BRA")) return [];
    const idx = await sidraIndex();
    const q = [ctx.query.text, ...ctx.query.concepts.map((k) => CONCEPTS.find((c) => c.key === k)?.name.replace(/\(.*?\)/g, ""))].filter(Boolean).join(" ");
    return searchIndex(idx, q, Math.min(ctx.limit, 12)).map((h) => ({
      id: `ibge-sidra:${h.id}`,
      title: h.title as string,
      description: `Pesquisa: ${h.survey as string}`,
      source: "ibge-sidra" as const,
      sourceName: "IBGE · SIDRA",
      institution: "IBGE",
      code: `Tabela ${h.id}`,
      countries: ["BRA"],
      formats: ["JSON", "CSV", "XLSX"] as DatasetResult["formats"],
      license: LICENSE,
      accessType: "api" as const,
      category: guessCategory(h.title as string, h.survey as string),
      links: {
        source: `https://sidra.ibge.gov.br/tabela/${h.id}`,
        api: `${API}/v3/agregados/${h.id}/metadados`,
        docs: SIDRA_DOCS,
      },
      series: { source: "ibge-sidra" as const, code: String(h.id) },
      score: h.score * 0.7,
    }));
  },

  async series(req: SeriesRequest): Promise<SeriesResponse> {
    const id = req.ref.code;
    if (!/^\d+$/.test(id)) throw new Error("Tabela SIDRA inválida.");
    const meta = await sidraMeta(id);
    if (!meta.nivelTerritorial?.Administrativo?.includes("N1")) {
      throw new Error("Esta tabela não possui o nível Brasil (N1); consulte-a diretamente no SIDRA.");
    }
    const variable = req.ref.params && /^\d+$/.test(req.ref.params) ? +req.ref.params : meta.variaveis[0]?.id;
    const v = meta.variaveis.find((x) => x.id === variable) ?? meta.variaveis[0];
    const url = `${API}/v3/agregados/${id}/periodos/-40/variaveis/${v.id}?localidades=N1[all]`;
    const res = await getJson<
      {
        id: string;
        variavel: string;
        unidade: string;
        resultados: {
          classificacoes: { nome: string; categoria: Record<string, string> }[];
          series: { localidade: { nome: string }; serie: Record<string, string> }[];
        }[];
      }[]
    >(url, { timeoutMs: 20000, ttlMs: 6 * 3600 * 1000 });
    const first = res[0];
    const resultado = first?.resultados?.[0];
    const s = resultado?.series?.[0];
    const points: SeriesPoint[] = Object.entries(s?.serie ?? {}).map(([period, raw]) => {
      const n = Number(String(raw).replace(",", "."));
      return { entity: "BRA", entityName: "Brasil", period, value: Number.isFinite(n) && !/^[.\-X]+$/.test(raw) ? n : null };
    });
    const catNotes = (resultado?.classificacoes ?? []).map((c) => `${c.nome}: ${Object.values(c.categoria).join(", ")}`);
    return {
      ref: req.ref,
      title: `${meta.nome} — ${v.nome}`,
      unit: first?.unidade ?? v.unidade,
      source: "ibge-sidra",
      sourceName: "IBGE · SIDRA",
      points: points.filter((p) => (!req.from || +p.period.slice(0, 4) >= req.from) && (!req.to || +p.period.slice(0, 4) <= req.to)),
      requestUrl: url,
      links: { source: meta.URL || `https://sidra.ibge.gov.br/tabela/${id}`, api: url, docs: SIDRA_DOCS },
      license: LICENSE,
      notes: [
        `Pesquisa: ${meta.pesquisa} · Periodicidade: ${meta.periodicidade.frequencia} (${meta.periodicidade.inicio}–${meta.periodicidade.fim})`,
        meta.variaveis.length > 1 ? `A tabela tem ${meta.variaveis.length} variáveis; exibindo "${v.nome}".` : undefined,
        catNotes.length ? `Categorias aplicadas pela API: ${catNotes.join(" · ")}` : undefined,
        "Prévia limitada aos 40 períodos mais recentes no nível Brasil.",
      ].filter(Boolean) as string[],
      frequency: meta.periodicidade.frequencia === "mensal" ? "monthly" : meta.periodicidade.frequencia === "trimestral" ? "quarterly" : "annual",
    };
  },
};
