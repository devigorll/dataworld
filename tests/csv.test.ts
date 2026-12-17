import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/server/connectors/csv";

describe("parseCsv", () => {
  it("lida com aspas, vírgulas e CRLF", () => {
    const rows = parseCsv('entity,code,year,v\r\n"Korea, South",KOR,2020,1.5\r\nBrazil,BRA,2021,\r\n');
    expect(rows).toEqual([
      ["entity", "code", "year", "v"],
      ["Korea, South", "KOR", "2020", "1.5"],
      ["Brazil", "BRA", "2021", ""],
    ]);
  });
});
