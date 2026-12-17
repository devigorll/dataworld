import "server-only";
import type { SourceId, SourceInfo } from "@/lib/shared/types";
import { bcb } from "./bcb";
import { datagov } from "./datagov";
import { eurostat } from "./eurostat";
import { ibge, ibgeSidra } from "./ibge";
import { imf } from "./imf";
import { oecd } from "./oecd";
import { owid } from "./owid";
import type { Connector } from "./types";
import { who } from "./who";
import { worldbank } from "./worldbank";

/** Active connectors, in display priority order. */
export const CONNECTORS: Connector[] = [worldbank, owid, imf, who, ibge, ibgeSidra, bcb, eurostat, oecd, datagov];

/**
 * Sources that were investigated but cannot be queried without credentials.
 * They are documented (and linked) but not called.
 */
export const DOCUMENTED_ONLY: SourceInfo[] = [
  {
    id: "faostat",
    name: "FAOSTAT",
    institution: "FAO — Organização das Nações Unidas para Alimentação e Agricultura",
    homepage: "https://www.fao.org/faostat/",
    docsUrl: "https://www.fao.org/faostat/en/docs/redoc-static.html",
    license: "CC BY 4.0 (política de dados abertos da FAO)",
    licenseUrl: "https://www.fao.org/contact-us/terms/db-terms-of-use/en/",
    commercialUse: "sim",
    auth: "key-required",
    cors: false,
    accessTypes: ["download"],
    formats: ["CSV", "ZIP"],
    coverage: "≈245 países e territórios; produção agrícola, uso da terra, comércio, preços, emissões",
    rateLimit: "Não documentado publicamente",
    notes:
      "A API (faostatservices.fao.org) respondeu HTTP 401 sem token: exige cadastro no Developer Portal. Dados de produção agrícola da FAO também aparecem via Our World in Data e World Bank (ex.: AG.PRD.CREL.MT).",
    enabled: false,
    disabledReason: "Exige token do FAOSTAT Developer Portal (não incluído).",
  },
  {
    id: "dadosgov-br",
    name: "Portal Brasileiro de Dados Abertos (dados.gov.br)",
    institution: "Governo Federal do Brasil (CGU)",
    homepage: "https://dados.gov.br/",
    docsUrl: "https://www.gov.br/conecta/catalogo/apis/api-portal-de-dados-abertos",
    license: "Varia por conjunto (em geral licenças abertas)",
    commercialUse: "verificar",
    auth: "key-required",
    cors: false,
    accessTypes: ["catalog"],
    formats: ["CSV", "JSON", "XML", "XLSX", "ZIP"],
    coverage: "Brasil — conjuntos de órgãos federais, estaduais e municipais",
    rateLimit: "Não documentado",
    notes:
      "A API pública (/dados/api/publico/conjuntos-dados) exige o cabeçalho chave-api-dados-abertos, obtido com login gov.br. Sem token não foi possível validar o formato da resposta, então a integração não foi ativada.",
    enabled: false,
    disabledReason: "Exige token gov.br (cabeçalho chave-api-dados-abertos).",
  },
];

export function getConnector(id: SourceId | string): Connector | undefined {
  return CONNECTORS.find((c) => c.info.id === id);
}

export function allSourceInfo(): SourceInfo[] {
  return [...CONNECTORS.map((c) => c.info), ...DOCUMENTED_ONLY];
}
