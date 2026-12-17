import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { extractCountries, normalize } from "./countries";
import type { CategoryId, ParsedQuery } from "./types";

const STOPWORDS = new Set(
  "a o as os de da do das dos em no na nos nas para por com e ou um uma uns umas que qual quais entre desde ate até the of in for and or to from by on at with vs x versus dados data dataset datasets taxa indice indicador indicadores serie series historico historica evolucao comparar comparacao".split(
    " ",
  ),
);

/**
 * Interprets a free-text search: countries, period, category and known indicator
 * concepts. Pure function (runs on the server and in tests).
 */
export function parseQuery(raw: string): ParsedQuery {
  const q: ParsedQuery = { raw, text: "", countries: [], concepts: [] };
  let work = raw;

  // ---- period ----
  const range = work.match(/\b(1[89]\d{2}|20\d{2})\s*(?:-|–|a|até|ate|to|\.\.)\s*(1[89]\d{2}|20\d{2})\b/i);
  if (range) {
    q.from = Math.min(+range[1], +range[2]);
    q.to = Math.max(+range[1], +range[2]);
    work = work.replace(range[0], " ");
  } else {
    const since = work.match(/\b(?:desde|since|a partir de|from|após|apos|after)\s+(1[89]\d{2}|20\d{2})\b/i);
    if (since) {
      q.from = +since[1];
      work = work.replace(since[0], " ");
    }
    const until = work.match(/\b(?:até|ate|until|before|antes de)\s+(1[89]\d{2}|20\d{2})\b/i);
    if (until) {
      q.to = +until[1];
      work = work.replace(until[0], " ");
    }
    if (!since && !until) {
      const lastN = work.match(/\b(?:ultimos|últimos|last)\s+(\d{1,2})\s+(?:anos|years)\b/i);
      if (lastN) {
        const y = new Date().getFullYear();
        q.from = y - +lastN[1];
        work = work.replace(lastN[0], " ");
      } else {
        const single = work.match(/\b(?:em|in)?\s*(1[89]\d{2}|20\d{2})\b/);
        if (single) {
          q.from = +single[1];
          q.to = +single[1];
          work = work.replace(single[0], " ");
        }
      }
    }
  }

  // ---- countries ----
  const { iso3, rest } = extractCountries(work);
  q.countries = iso3;
  let text = ` ${rest} `;

  // ---- concepts (longest keyword first) ----
  const kw: { k: string; key: string }[] = [];
  for (const c of CONCEPTS) {
    for (const k of c.keywords) kw.push({ k: normalize(k), key: c.key });
    kw.push({ k: normalize(c.name), key: c.key });
    kw.push({ k: normalize(c.nameEn), key: c.key });
  }
  kw.sort((a, b) => b.k.length - a.k.length);
  for (const { k, key } of kw) {
    if (k.length < 2) continue;
    if (text.includes(` ${k} `) && !q.concepts.includes(key)) q.concepts.push(key);
  }
  // keep the concept list focused: concepts matched by the longest keyword come first
  q.concepts = q.concepts.slice(0, 8);

  // ---- category ----
  let cat: CategoryId | undefined;
  for (const c of CATEGORIES) {
    if (c.keywords.some((k) => text.includes(` ${normalize(k)} `))) {
      cat = c.id;
      break;
    }
  }
  if (!cat && q.concepts.length) {
    cat = CONCEPTS.find((c) => c.key === q.concepts[0])?.category;
  }
  q.category = cat;

  text = text
    .split(" ")
    .filter((w) => w && !STOPWORDS.has(w))
    .join(" ")
    .trim();
  q.text = text;
  return q;
}

/** Text to send to upstream search APIs (OWID, CKAN...). Prefers English concept names. */
export function upstreamQueryText(q: ParsedQuery, lang: "en" | "pt" = "en"): string {
  if (q.concepts.length) {
    const c = CONCEPTS.find((x) => x.key === q.concepts[0]);
    if (c) return lang === "en" ? c.nameEn.replace(/\(.*?\)/g, "").trim() : c.name.replace(/\(.*?\)/g, "").trim();
  }
  return q.text || q.raw;
}
