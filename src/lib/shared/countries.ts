import countries from "i18n-iso-countries";
import pt from "i18n-iso-countries/langs/pt.json";
import en from "i18n-iso-countries/langs/en.json";

countries.registerLocale(pt);
countries.registerLocale(en);

export interface CountryRef {
  iso3: string;
  iso2: string;
  name: string; // pt-BR
  nameEn: string;
}

/** Natural Earth uses a few non-ISO codes for disputed areas; map the ones we can. */
const NON_ISO: Record<string, { iso2: string; name: string; nameEn: string }> = {
  XKX: { iso2: "XK", name: "Kosovo", nameEn: "Kosovo" },
  KOS: { iso2: "XK", name: "Kosovo", nameEn: "Kosovo" },
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9&%.+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let _all: CountryRef[] | null = null;
export function allCountries(): CountryRef[] {
  if (_all) return _all;
  const codes = countries.getAlpha3Codes(); // iso3 -> iso2
  _all = Object.entries(codes).map(([iso3, iso2]) => ({
    iso3,
    iso2,
    name: countries.getName(iso2, "pt") ?? iso3,
    nameEn: countries.getName(iso2, "en") ?? iso3,
  }));
  for (const [iso3, v] of Object.entries(NON_ISO)) {
    if (!_all.some((c) => c.iso3 === iso3)) _all.push({ iso3, ...v });
  }
  _all.sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return _all;
}

export function countryByIso3(iso3?: string | null): CountryRef | undefined {
  if (!iso3) return undefined;
  const up = iso3.toUpperCase();
  return allCountries().find((c) => c.iso3 === up);
}

export function iso2to3(iso2: string): string | undefined {
  return countries.alpha2ToAlpha3(iso2.toUpperCase()) ?? undefined;
}

/** Extra aliases people actually type (pt + en), normalised. */
const ALIASES: Record<string, string> = {
  eua: "USA",
  usa: "USA",
  "estados unidos": "USA",
  "united states": "USA",
  america: "USA",
  us: "USA",
  "reino unido": "GBR",
  uk: "GBR",
  inglaterra: "GBR",
  britain: "GBR",
  "great britain": "GBR",
  england: "GBR",
  russia: "RUS",
  "coreia do sul": "KOR",
  "south korea": "KOR",
  "coreia do norte": "PRK",
  "north korea": "PRK",
  holanda: "NLD",
  holland: "NLD",
  "paises baixos": "NLD",
  netherlands: "NLD",
  china: "CHN",
  taiwan: "TWN",
  irã: "IRN",
  ira: "IRN",
  iran: "IRN",
  vietna: "VNM",
  vietnam: "VNM",
  bolivia: "BOL",
  venezuela: "VEN",
  tanzania: "TZA",
  siria: "SYR",
  syria: "SYR",
  laos: "LAO",
  "republica tcheca": "CZE",
  tchequia: "CZE",
  czechia: "CZE",
  "czech republic": "CZE",
  "costa do marfim": "CIV",
  "ivory coast": "CIV",
  "congo kinshasa": "COD",
  "rd congo": "COD",
  drc: "COD",
  "emirados arabes": "ARE",
  uae: "ARE",
  "arabia saudita": "SAU",
  "saudi arabia": "SAU",
  alemanha: "DEU",
  germany: "DEU",
  japao: "JPN",
  japan: "JPN",
  brasil: "BRA",
  brazil: "BRA",
  noruega: "NOR",
  norway: "NOR",
  "africa do sul": "ZAF",
  "south africa": "ZAF",
  mexico: "MEX",
  kosovo: "XKX",
  palestina: "PSE",
  palestine: "PSE",
  micronesia: "FSM",
  moldavia: "MDA",
  moldova: "MDA",
  turquia: "TUR",
  turkey: "TUR",
  turkiye: "TUR",
  "nova zelandia": "NZL",
  "new zealand": "NZL",
};

let _index: { key: string; iso3: string }[] | null = null;
function nameIndex() {
  if (_index) return _index;
  const map = new Map<string, string>();
  for (const c of allCountries()) {
    const iso2 = c.iso2;
    const ptNames = (countries.getNames("pt", { select: "all" }) as unknown as Record<string, string[]>)[iso2] ?? [c.name];
    const enNames = (countries.getNames("en", { select: "all" }) as unknown as Record<string, string[]>)[iso2] ?? [c.nameEn];
    for (const n of [...ptNames, ...enNames]) {
      const k = normalize(n);
      if (k.length >= 3 && !map.has(k)) map.set(k, c.iso3);
    }
  }
  for (const [k, v] of Object.entries(ALIASES)) map.set(normalize(k), v);
  // Longest names first so "guine equatorial" wins over "guine".
  _index = [...map.entries()].map(([key, iso3]) => ({ key, iso3 })).sort((a, b) => b.key.length - a.key.length);
  return _index;
}

/**
 * Finds country names inside a free-text query. Returns ISO3 codes and the text with
 * the matched names removed. Short aliases (e.g. "us", "uk") only match as whole words.
 */
export function extractCountries(text: string): { iso3: string[]; rest: string } {
  let rest = ` ${normalize(text)} `;
  const found: string[] = [];
  for (const { key, iso3 } of nameIndex()) {
    const needle = ` ${key} `;
    const idx = rest.indexOf(needle);
    if (idx >= 0) {
      // ambiguous short words that are also common Portuguese words
      // "us" only counts when written in upper case ("GDP US"), never as a plain word
      if (key === "us" && !/\bUS\b/.test(text)) continue;
      if (!found.includes(iso3)) found.push(iso3);
      rest = rest.slice(0, idx) + " " + rest.slice(idx + needle.length - 1);
    }
  }
  return { iso3: found, rest: rest.replace(/\s+/g, " ").trim() };
}

export function flagUrl(iso2?: string | null) {
  if (!iso2) return undefined;
  return `/flags/${iso2.toUpperCase()}.svg`;
}
