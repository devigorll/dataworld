import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseCsv, toCsv } from "@/lib/server/connectors/csv";
import { owid } from "@/lib/server/connectors/owid";
import { worldbank } from "@/lib/server/connectors/worldbank";

// Real upstream responses captured earlier (see tests/e2e/fixtures.json).
const fixtures = JSON.parse(readFileSync(path.join(import.meta.dirname, "e2e/fixtures.json"), "utf8")) as Record<string, string>;

afterEach(() => vi.unstubAllGlobals());

describe("toCsv", () => {
  it("faz escape de vírgulas, aspas e valores nulos", () => {
    const csv = toCsv([
      ["a", "b", "c"],
      ['Korea, "South"', null, 1.5],
    ]);
    expect(parseCsv(csv)).toEqual([
      ["a", "b", "c"],
      ['Korea, "South"', "", "1.5"],
    ]);
  });
});

describe("download", () => {
  it("World Bank: pede todos os países e converte o JSON para CSV", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => {
      urls.push(u);
      return new Response(fixtures["wbLatest:SP.POP.TOTL"], { status: 200 });
    });
    const file = await worldbank.download!({ source: "worldbank", code: "SP.POP.TOTL" });
    expect(urls[0]).toContain("/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000");
    const rows = parseCsv(file.body as string);
    expect(rows[0]).toEqual(["country_iso3", "country_name", "indicator_code", "indicator_name", "year", "value"]);
    const wb = JSON.parse(fixtures["wbLatest:SP.POP.TOTL"])[1];
    expect(rows.length - 1).toBe(wb.length);
    expect(rows[1][0]).toBe(wb[0].countryiso3code);
    expect(file.filename).toBe("worldbank_SP.POP.TOTL.csv");
  });

  it("OWID: repassa o CSV completo e explica o 403 de dados não redistribuíveis", async () => {
    vi.stubGlobal("fetch", async () => new Response(fixtures.owidCsv, { status: 200 }));
    const file = await owid.download!({ source: "owid", code: "population" });
    expect(await new Response(file.body).text()).toBe(fixtures.owidCsv);
    expect(file.upstreamUrl).toBe("https://ourworldindata.org/grapher/population.csv");

    vi.stubGlobal("fetch", async () => new Response("forbidden", { status: 403 }));
    await expect(owid.download!({ source: "owid", code: "population" })).rejects.toThrow(/redistribuir/);
  });
});
