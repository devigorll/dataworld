import { describe, expect, it } from "vitest";
import { parseQuery } from "@/lib/shared/query";

describe("parseQuery", () => {
  it("entende país e indicador em português", () => {
    const q = parseQuery("População do Brasil");
    expect(q.countries).toEqual(["BRA"]);
    expect(q.concepts[0]).toBe("pop_total");
    expect(q.category).toBe("population");
  });
  it("PIB da Alemanha", () => {
    const q = parseQuery("PIB da Alemanha");
    expect(q.countries).toEqual(["DEU"]);
    expect(q.concepts).toContain("gdp");
    expect(q.category).toBe("economy");
  });
  it("desemprego nos Estados Unidos", () => {
    const q = parseQuery("Desemprego nos Estados Unidos");
    expect(q.countries).toEqual(["USA"]);
    expect(q.concepts[0]).toBe("unemployment");
  });
  it("emissões de carbono da China", () => {
    const q = parseQuery("Emissões de carbono da China");
    expect(q.countries).toEqual(["CHN"]);
    expect(q.concepts).toContain("co2_total");
  });
  it("expectativa de vida no Japão", () => {
    const q = parseQuery("Expectativa de vida no Japão");
    expect(q.countries).toEqual(["JPN"]);
    expect(q.concepts[0]).toBe("life_exp");
  });
  it("IDH da Noruega", () => {
    const q = parseQuery("Índice de desenvolvimento humano da Noruega");
    expect(q.countries).toEqual(["NOR"]);
    expect(q.concepts[0]).toBe("hdi");
  });
  it("produção agrícola da Argentina", () => {
    const q = parseQuery("Produção agrícola da Argentina");
    expect(q.countries).toEqual(["ARG"]);
    expect(q.category).toBe("agriculture");
  });
  it("comparação e período", () => {
    const q = parseQuery("inflação Brasil x Argentina 2000-2020");
    expect(q.countries.sort()).toEqual(["ARG", "BRA"]);
    expect(q.from).toBe(2000);
    expect(q.to).toBe(2020);
    expect(q.concepts[0]).toBe("inflation");
  });
  it("desde ano", () => {
    const q = parseQuery("GDP growth India since 1990");
    expect(q.countries).toEqual(["IND"]);
    expect(q.from).toBe(1990);
    expect(q.to).toBeUndefined();
  });
  it("não confunde palavras comuns com países", () => {
    const q = parseQuery("taxa de juros");
    expect(q.countries).toEqual([]);
  });
});

import { pivot } from "@/components/charts/SeriesChart";
describe("pivot", () => {
  it("keeps the colour slot tied to the requested country order", () => {
    const pts = [
      { entity: "ARG", entityName: "Argentina", period: "2020", value: 1 },
      { entity: "BRA", entityName: "Brazil", period: "2020", value: 2 },
    ];
    const p = pivot(pts, ["BRA", "ARG"]);
    expect(p.entities.map((e) => [e.id, e.slot])).toEqual([["BRA", 0], ["ARG", 1]]);
    const missing = pivot(pts.slice(0, 1), ["BRA", "ARG"]);
    expect(missing.entities[0].slot).toBe(1);
  });
});
