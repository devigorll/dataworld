import "server-only";
import { CONCEPTS } from "@/data/catalog";
import { countryByIso3 } from "@/lib/shared/countries";
import type { CategoryId, CountryProfile } from "@/lib/shared/types";
import { describeError, getJson } from "./http";
import { eurostatCovers } from "./connectors/eurostat";
import { ibgeIndicators } from "./connectors/ibge";

const IBGE = "https://servicodados.ibge.gov.br/api/v1/paises";
const WB = "https://api.worldbank.org/v2";

interface IbgePais {
  id: { M49: number; "ISO-3166-1-ALPHA-2": string; "ISO-3166-1-ALPHA-3": string };
  nome: { abreviado: string; "abreviado-EN"?: string };
  area?: { total: string; unidade: { símbolo: string } };
  localizacao?: { regiao?: { nome: string }; "sub-regiao"?: { nome: string }; "regiao-intermediaria"?: { nome: string } | null };
  linguas?: { nome: string }[];
  governo?: { capital?: { nome: string } };
  "unidades-monetarias"?: { id: { "ISO-4217-ALPHA": string }; nome: string }[];
  historico?: string;
}

interface WbCountry {
  id: string;
  iso2Code: string;
  name: string;
  region: { value: string };
  incomeLevel: { value: string };
  capitalCity: string;
  longitude: string;
  latitude: string;
}

export async function getCountryProfile(iso3: string): Promise<CountryProfile> {
  const ref = countryByIso3(iso3);
  if (!ref) throw new Error("País não reconhecido.");
  const warnings: string[] = [];
  const profile: CountryProfile = {
    iso3: ref.iso3,
    iso2: ref.iso2,
    name: ref.name,
    nameEn: ref.nameEn,
    currencies: [],
    languages: [],
    sources: [],
    warnings,
  };

  const [ibge, wb, pop] = await Promise.allSettled([
    getJson<IbgePais[]>(`${IBGE}/${ref.iso2}`, { timeoutMs: 12000, ttlMs: 7 * 24 * 3600 * 1000 }),
    getJson<[unknown, WbCountry[] | null]>(`${WB}/country/${ref.iso3}?format=json`, { timeoutMs: 12000, ttlMs: 7 * 24 * 3600 * 1000 }),
    getJson<[unknown, { date: string; value: number | null }[] | null]>(`${WB}/country/${ref.iso3}/indicator/SP.POP.TOTL?format=json&mrnev=1`, {
      timeoutMs: 12000,
      ttlMs: 24 * 3600 * 1000,
    }),
  ]);

  if (ibge.status === "fulfilled" && ibge.value[0]) {
    const p = ibge.value[0];
    profile.name = p.nome.abreviado || profile.name;
    profile.capital = p.governo?.capital?.nome;
    profile.continent = p.localizacao?.regiao?.nome;
    profile.subregion = p.localizacao?.["sub-regiao"]?.nome;
    profile.region = p.localizacao?.["regiao-intermediaria"]?.nome ?? undefined;
    if (p.area?.total) {
      const v = Number(p.area.total.replace(/\./g, "").replace(",", "."));
      if (Number.isFinite(v)) profile.area = { value: v, unit: p.area.unidade?.símbolo ?? "km²" };
    }
    profile.currencies = (p["unidades-monetarias"] ?? []).map((m) => ({ code: m.id["ISO-4217-ALPHA"], name: m.nome }));
    profile.languages = (p.linguas ?? []).map((l) => l.nome);
    profile.history = p.historico;
    profile.sources.push({ label: "IBGE · API de Países", url: `${IBGE}/${ref.iso2}` });
  } else {
    warnings.push(`Perfil IBGE indisponível: ${ibge.status === "rejected" ? describeError(ibge.reason) : "país não encontrado"}`);
  }

  if (wb.status === "fulfilled" && wb.value[1]?.[0]) {
    const c = wb.value[1][0];
    profile.capital = profile.capital ?? (c.capitalCity || undefined);
    profile.incomeLevel = c.incomeLevel?.value && c.incomeLevel.value !== "Aggregates" ? c.incomeLevel.value : undefined;
    profile.region = profile.region ?? c.region?.value?.trim();
    if (c.latitude && c.longitude) profile.latlng = [Number(c.latitude), Number(c.longitude)];
    profile.sources.push({ label: "World Bank · Country API", url: `${WB}/country/${ref.iso3}?format=json` });
  } else {
    warnings.push(`Metadados do World Bank indisponíveis: ${wb.status === "rejected" ? describeError(wb.reason) : "país não listado"}`);
  }

  if (pop.status === "fulfilled" && pop.value[1]?.[0]?.value != null) {
    const r = pop.value[1][0];
    profile.population = { value: r.value!, year: r.date, source: "World Bank (SP.POP.TOTL)" };
  }

  return profile;
}

export interface LatestValue {
  concept: string;
  source: "worldbank" | "ibge";
  code: string;
  year?: string;
  value?: number | null;
  available: boolean;
}

/**
 * Latest value of the curated indicators of one category for one country.
 * Uses one World Bank request (multi-indicator) – this both shows a headline number
 * and verifies that the dataset has data for the country.
 */
export async function getCategoryOverview(iso3: string, category: CategoryId) {
  const ref = countryByIso3(iso3);
  if (!ref) throw new Error("País não reconhecido.");
  const concepts = CONCEPTS.filter((c) => c.category === category);
  const wbCodes = concepts.map((c) => c.sources.worldbank).filter(Boolean) as string[];
  const latest: Record<string, LatestValue> = {};
  let wbError: string | undefined;
  if (wbCodes.length) {
    // One request per indicator: the multi-indicator form of the WB API was observed to hang
    // for long lists, while single-indicator calls are fast and cache independently.
    const results = await Promise.allSettled(
      wbCodes.map((code) =>
        getJson<[unknown, { indicator: { id: string }; date: string; value: number | null }[] | null]>(
          `${WB}/country/${ref.iso3}/indicator/${code}?format=json&mrnev=1`,
          { timeoutMs: 8000, ttlMs: 12 * 3600 * 1000, retries: 1 },
        ).then((res) => ({ code, row: res[1]?.[0] })),
      ),
    );
    let failed = 0;
    results.forEach((r, i) => {
      const code = wbCodes[i];
      const c = concepts.find((x) => x.sources.worldbank === code)!;
      if (r.status === "fulfilled") {
        const row = r.value.row;
        latest[c.key] = { concept: c.key, source: "worldbank", code, year: row?.date, value: row?.value ?? null, available: row?.value != null };
      } else failed++;
    });
    if (failed) wbError = `${failed} de ${wbCodes.length} indicadores não responderam a tempo (${describeError((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason)})`;
  }
  let ibgeOk = false;
  try {
    const list = await ibgeIndicators();
    ibgeOk = list.length > 0;
  } catch {
    /* ignore */
  }
  return {
    country: ref.iso3,
    category,
    concepts: concepts.map((c) => ({
      key: c.key,
      name: c.name,
      nameEn: c.nameEn,
      sources: {
        worldbank: c.sources.worldbank,
        owid: c.sources.owid,
        imf: c.sources.imf,
        who: c.sources.who,
        ibge: ibgeOk ? c.sources.ibge : undefined,
        eurostat: c.sources.eurostat && eurostatCovers(ref.iso3) ? c.sources.eurostat.dataset : undefined,
      },
      latest: latest[c.key],
    })),
    warnings: wbError ? [`World Bank: ${wbError}`] : [],
  };
}
