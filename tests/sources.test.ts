import { afterEach, describe, expect, it, vi } from "vitest";
import { describeError, UpstreamError } from "@/lib/server/http";
import { ibge } from "@/lib/server/connectors/ibge";

describe("describeError", () => {
  it("does not report a rejected query as a network failure", () => {
    expect(describeError(new UpstreamError("HTTP 400", 400, "https://x", "http"))).toBe("A fonte recusou a consulta (HTTP 400).");
    expect(describeError(new UpstreamError("down", undefined, "https://x", "network"))).toBe("Falha de rede ao consultar a fonte.");
    expect(describeError(new UpstreamError("HTTP 503", 503, "https://x", "http"))).toContain("indisponível");
  });
});

describe("IBGE series", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the countries that answered when another one fails", async () => {
    const body = [
      {
        id: 77849,
        indicador: "População - População total",
        unidade: { id: "habitantes", multiplicador: 1 },
        series: [{ pais: { id: "BR", nome: "Brasil" }, serie: [{ "2022": "210306415" }, { "2023": "211140729" }] }],
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("/paises/BR/") ? new Response(JSON.stringify(body), { status: 200 }) : new Response("{}", { status: 404 }),
      ),
    );
    const res = await ibge.series!({ ref: { source: "ibge", code: "77849" }, countries: ["BRA", "ARG"] });
    expect(res.points.map((p) => [p.entity, p.period, p.value])).toEqual([
      ["BRA", "2022", 210306415],
      ["BRA", "2023", 211140729],
    ]);
    expect(res.notes?.some((n) => n.includes("Argentina") && n.includes("404"))).toBe(true);
  });
});
