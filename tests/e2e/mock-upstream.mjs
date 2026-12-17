/**
 * Test-only: replaces global fetch in the Next.js server process so the UI can be
 * exercised end-to-end without network access. Bodies come from tests/e2e/fixtures.json,
 * which holds REAL responses captured from the upstream APIs (trimmed for size).
 * Any upstream URL without a fixture fails like a blocked network call, which also
 * exercises the error states.
 *
 * Usage: NODE_OPTIONS="--import ./tests/e2e/mock-upstream.mjs" next start
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const fixtures = JSON.parse(readFileSync(path.join(import.meta.dirname, "fixtures.json"), "utf8"));
const realFetch = globalThis.fetch;

/** [predicate, fixture key or key builder] — first match wins. */
const routes = [
  [(u) => u.hostname === "servicodados.ibge.gov.br" && u.pathname === "/api/v1/paises/BR", "ibgeBR"],
  [(u) => u.hostname === "servicodados.ibge.gov.br" && u.pathname === "/api/v1/paises/indicadores/", "ibgeIndicadores"],
  [(u) => u.hostname === "servicodados.ibge.gov.br" && u.pathname === "/api/v1/paises/BR/indicadores/77849", "ibgeBRpop"],
  [(u) => u.hostname === "api.worldbank.org" && u.pathname === "/v2/country/BRA" , "wbCountry"],
  [
    (u) => u.hostname === "api.worldbank.org" && u.pathname.startsWith("/v2/country/BRA/indicator/") && u.searchParams.has("mrnev"),
    (u) => "wbLatest:" + u.pathname.split("/").pop(),
  ],
  [(u) => u.hostname === "api.worldbank.org" && /^\/v2\/country\/(BRA;ARG|BRA)\/indicator\/SP\.POP\.TOTL$/.test(u.pathname), "wbSeries"],
  [(u) => u.hostname === "api.worldbank.org" && u.pathname === "/v2/indicator/SP.POP.TOTL", "wbInd"],
  [(u) => u.hostname === "api.worldbank.org" && u.pathname === "/v2/source/2/indicator", "wdi"],
  [(u) => u.hostname === "api.worldbank.org" && u.pathname === "/v2/topic", "wbTopic"],
  [(u) => u.hostname === "ourworldindata.org" && u.pathname === "/api/search", "owidSearch"],
  [(u) => u.hostname === "ourworldindata.org" && u.pathname === "/grapher/population.csv", "owidCsv"],
  [(u) => u.hostname === "ourworldindata.org" && u.pathname === "/grapher/population.metadata.json", "owidMeta"],
  [(u) => u.hostname === "ec.europa.eu" && u.pathname.endsWith("/data/nama_10_gdp"), "es"],
  [(u) => u.hostname === "api.bcb.gov.br" && u.pathname.startsWith("/dados/serie/bcdata.sgs.43"), "bcb433"],
];

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname.endsWith("googleapis.com") || url.hostname.endsWith("gstatic.com")) {
    return realFetch(input, init);
  }
  const hit = routes.find(([pred]) => pred(url));
  const key = hit ? (typeof hit[1] === "function" ? hit[1](url) : hit[1]) : null;
  if (!key || fixtures[key] == null) {
    await new Promise((r) => setTimeout(r, 50));
    throw new TypeError(`fetch failed (sem fixture para ${url.hostname}${url.pathname})`);
  }
  const body = fixtures[key];
  const isCsv = url.pathname.endsWith(".csv");
  return new Response(body, { status: 200, headers: { "content-type": isCsv ? "text/csv" : "application/json" } });
};
