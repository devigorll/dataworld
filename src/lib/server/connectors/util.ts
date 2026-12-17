import MiniSearch from "minisearch";
import { normalize } from "@/lib/shared/countries";
import type { CategoryId, SearchFilters } from "@/lib/shared/types";
import { CATEGORIES } from "@/data/catalog";

/** Guess one of our categories from arbitrary topic/theme strings. */
export function guessCategory(...texts: (string | undefined | null)[]): CategoryId | undefined {
  const t = ` ${normalize(texts.filter(Boolean).join(" "))} `;
  const rules: [CategoryId, RegExp][] = [
    ["agriculture", /agricult|agro|food|aliment|crop|cereal|livestock|pecuar|fish|pesca|rural/],
    ["energy", /energ|electric|eletric|fuel|combust|oil|petrol|gas natural|renewabl|renovav|mining|miner/],
    ["environment", /environment|ambient|climate|clima|emission|emisso|co2|carbon|forest|florest|pollut|polui|water resour|biodivers/],
    ["health", /health|saude|mortal|disease|doenc|hospital|immuniz|vacin|nutri|hiv|malaria|tubercul|medic/],
    ["education", /educa|school|escol|literac|alfabet|enrol|matricul|teacher|professor|ensino/],
    ["trade", /trade|comerci|export|import|tariff|tarif|touris|turism|balance of payment/],
    ["technology", /technolog|tecnolog|internet|research|pesquisa|patent|innovat|inovac|ict|telecom|science|cienc/],
    ["infrastructure", /infrastruct|infraestrut|transport|road|rodov|rail|ferrov|sanitat|saneam|urban dev|housing|habitac/],
    ["population", /population|popula|demogra|birth|nasciment|fertil|fecund|migra|age |idade|census|censo/],
    ["social", /poverty|pobreza|inequal|desigual|gender|genero|social|labor|trabalh|employ|emprego|protection|crime|violen/],
    [
      "economy",
      /econom|gdp|pib|financ|inflat|inflac|price|preco|debt|divid|fiscal|monet|exchange|cambio|interest|juros|bank|banc|invest|private sector|public sector|income|renda/,
    ],
  ];
  for (const [cat, re] of rules) if (re.test(t)) return cat;
  return undefined;
}

export function categoryLabel(id?: CategoryId) {
  return CATEGORIES.find((c) => c.id === id)?.name;
}

export interface IndexDoc {
  id: string;
  title: string;
  text?: string;
  [k: string]: unknown;
}

export function buildIndex<T extends IndexDoc>(docs: T[], storeFields: string[] = []) {
  const ms = new MiniSearch<T>({
    fields: ["title", "text"],
    storeFields: ["id", "title", ...storeFields],
    processTerm: (term) => {
      const n = normalize(term);
      return n.length > 1 ? n : null;
    },
    searchOptions: { boost: { title: 3 }, prefix: true, fuzzy: 0.15, combineWith: "AND" },
  });
  ms.addAll(docs);
  return ms;
}

/** Search with AND first, then fall back to OR so multi-word queries still return something. */
export function searchIndex<T extends IndexDoc>(ms: MiniSearch<T>, text: string, limit: number) {
  if (!text.trim()) return [];
  let hits = ms.search(text);
  if (hits.length < 3) {
    const more = ms.search(text, { combineWith: "OR" });
    const seen = new Set(hits.map((h) => h.id));
    hits = hits.concat(more.filter((h) => !seen.has(h.id)).map((h) => ({ ...h, score: h.score * 0.5 })));
  }
  return hits.slice(0, limit);
}

export function yearRange(years: (string | number)[]): string | undefined {
  const ys = years.map((y) => parseInt(String(y), 10)).filter((y) => !Number.isNaN(y));
  if (!ys.length) return undefined;
  const a = Math.min(...ys);
  const b = Math.max(...ys);
  return a === b ? String(a) : `${a}–${b}`;
}

export function passesPeriod(range: string | undefined, f: SearchFilters): boolean {
  if (!range || (!f.from && !f.to)) return true;
  const m = range.match(/(\d{4})(?:–(\d{4}))?/);
  if (!m) return true;
  const a = +m[1];
  const b = m[2] ? +m[2] : a;
  if (f.from && b < f.from) return false;
  if (f.to && a > f.to) return false;
  return true;
}

export function truncate(s: string | undefined | null, n = 280) {
  if (!s) return undefined;
  const clean = s.replace(/\s+/g, " ").trim();
  return clean.length > n ? clean.slice(0, n - 1) + "…" : clean;
}
