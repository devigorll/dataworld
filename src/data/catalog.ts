import type { CategoryId } from "@/lib/shared/types";

/**
 * Curated catalog of core indicators ("concepts") mapped to the code each integrated
 * source uses. Every code below was checked against the live source APIs
 * (see scripts/verify-catalog.md and docs/SOURCES.md). The catalog does NOT store data:
 * it only tells the connectors what to ask for. Search is not limited to this list —
 * connectors also search the full live indicator lists of each source.
 *
 * Eurostat params are query strings for the Eurostat Statistics API (geo is added at runtime).
 */
export interface ConceptSources {
  worldbank?: string;
  owid?: string;
  imf?: string;
  who?: string; // WHO GHO indicator code (country-level, both sexes when applicable)
  whoFilter?: string; // extra OData filter, e.g. "Dim1 eq 'SEX_BTSX'"
  ibge?: number; // IBGE "Países" indicator id
  eurostat?: { dataset: string; params: string; label: string; unit: string };
}

export interface Concept {
  key: string;
  category: CategoryId;
  name: string; // pt-BR
  nameEn: string;
  unitHint?: string;
  /** Lower-case keywords (pt + en) used by the query interpreter. */
  keywords: string[];
  sources: ConceptSources;
}

export const CATEGORIES: { id: CategoryId; name: string; nameEn: string; color: string; keywords: string[] }[] = [
  {
    id: "economy",
    name: "Economia",
    nameEn: "Economy",
    color: "#7DD3A8",
    keywords: ["economia", "economy", "economico", "economic", "financas", "finance", "macroeconomia"],
  },
  {
    id: "population",
    name: "População",
    nameEn: "Population",
    color: "#8AB4F8",
    keywords: ["populacao", "population", "demografia", "demography", "demografico", "habitantes"],
  },
  { id: "health", name: "Saúde", nameEn: "Health", color: "#F28B82", keywords: ["saude", "health", "medicina", "doenca", "disease"] },
  { id: "education", name: "Educação", nameEn: "Education", color: "#FDD663", keywords: ["educacao", "education", "escola", "school", "ensino"] },
  {
    id: "environment",
    name: "Meio ambiente",
    nameEn: "Environment",
    color: "#81C995",
    keywords: ["meio ambiente", "ambiente", "environment", "clima", "climate", "sustentabilidade", "sustainability"],
  },
  {
    id: "agriculture",
    name: "Agricultura",
    nameEn: "Agriculture",
    color: "#E6C07B",
    keywords: ["agricultura", "agriculture", "agricola", "agro", "alimentos", "food", "agropecuaria"],
  },
  {
    id: "energy",
    name: "Energia",
    nameEn: "Energy",
    color: "#FCAD70",
    keywords: ["energia", "energy", "eletricidade", "electricity", "renovavel", "renewable"],
  },
  {
    id: "trade",
    name: "Comércio exterior",
    nameEn: "Trade",
    color: "#C58AF9",
    keywords: ["comercio", "trade", "exportacao", "importacao", "comercio exterior"],
  },
  {
    id: "infrastructure",
    name: "Infraestrutura",
    nameEn: "Infrastructure",
    color: "#A8B4C4",
    keywords: ["infraestrutura", "infrastructure", "saneamento", "transporte", "transport"],
  },
  { id: "technology", name: "Tecnologia", nameEn: "Technology", color: "#78D9EC", keywords: ["tecnologia", "technology", "inovacao", "innovation", "digital"] },
  {
    id: "social",
    name: "Desenvolvimento social",
    nameEn: "Social development",
    color: "#FF8BCB",
    keywords: ["social", "desenvolvimento", "development", "desigualdade", "inequality", "pobreza"],
  },
];

export const CONCEPTS: Concept[] = [
  // ---------------- População ----------------
  {
    key: "pop_total",
    category: "population",
    name: "População total",
    nameEn: "Population, total",
    keywords: ["populacao", "population", "habitantes", "populacao total", "inhabitants"],
    sources: {
      worldbank: "SP.POP.TOTL",
      owid: "population",
      ibge: 77849,
      eurostat: { dataset: "demo_pjan", params: "sex=T&age=TOTAL", label: "Population on 1 January", unit: "pessoas" },
    },
  },
  {
    key: "pop_growth",
    category: "population",
    name: "Crescimento populacional (% anual)",
    nameEn: "Population growth (annual %)",
    keywords: ["crescimento populacional", "population growth", "taxa de crescimento"],
    sources: { worldbank: "SP.POP.GROW", ibge: 77852 },
  },
  {
    key: "pop_density",
    category: "population",
    name: "Densidade demográfica",
    nameEn: "Population density",
    keywords: ["densidade", "density", "densidade demografica", "population density"],
    sources: { worldbank: "EN.POP.DNST", ibge: 77844 },
  },
  {
    key: "pop_urban",
    category: "population",
    name: "População urbana (% do total)",
    nameEn: "Urban population (% of total)",
    keywords: ["urbana", "urban", "urbanizacao", "urbanization"],
    sources: { worldbank: "SP.URB.TOTL.IN.ZS", ibge: 77848 },
  },
  {
    key: "pop_rural",
    category: "population",
    name: "População rural (% do total)",
    nameEn: "Rural population (% of total)",
    keywords: ["rural", "populacao rural"],
    sources: { worldbank: "SP.RUR.TOTL.ZS", ibge: 77847 },
  },
  {
    key: "pop_0014",
    category: "population",
    name: "População de 0 a 14 anos (% do total)",
    nameEn: "Population ages 0-14 (% of total)",
    keywords: ["faixa etaria", "age group", "jovens", "criancas", "0-14", "idade"],
    sources: { worldbank: "SP.POP.0014.TO.ZS" },
  },
  {
    key: "pop_1564",
    category: "population",
    name: "População de 15 a 64 anos (% do total)",
    nameEn: "Population ages 15-64 (% of total)",
    keywords: ["faixa etaria", "age group", "idade ativa", "working age", "15-64", "idade"],
    sources: { worldbank: "SP.POP.1564.TO.ZS" },
  },
  {
    key: "pop_65",
    category: "population",
    name: "População com 65 anos ou mais (% do total)",
    nameEn: "Population ages 65+ (% of total)",
    keywords: ["faixa etaria", "idosos", "elderly", "envelhecimento", "aging", "65", "idade"],
    sources: { worldbank: "SP.POP.65UP.TO.ZS" },
  },
  {
    key: "pop_female",
    category: "population",
    name: "População feminina (% do total)",
    nameEn: "Population, female (% of total)",
    keywords: ["mulheres", "women", "female", "feminina", "sexo"],
    sources: { worldbank: "SP.POP.TOTL.FE.ZS" },
  },
  {
    key: "fertility",
    category: "population",
    name: "Taxa de fecundidade (filhos por mulher)",
    nameEn: "Fertility rate (births per woman)",
    keywords: ["fecundidade", "fertilidade", "fertility", "filhos por mulher"],
    sources: { worldbank: "SP.DYN.TFRT.IN", owid: "children-born-per-woman" },
  },
  {
    key: "birth_rate",
    category: "population",
    name: "Taxa bruta de natalidade (por mil)",
    nameEn: "Birth rate, crude (per 1,000)",
    keywords: ["natalidade", "birth rate", "nascimentos", "births"],
    sources: { worldbank: "SP.DYN.CBRT.IN", ibge: 77851 },
  },
  {
    key: "death_rate",
    category: "population",
    name: "Taxa bruta de mortalidade (por mil)",
    nameEn: "Death rate, crude (per 1,000)",
    keywords: ["mortalidade", "death rate", "obitos", "deaths"],
    sources: { worldbank: "SP.DYN.CDRT.IN", ibge: 77850 },
  },

  // ---------------- Economia ----------------
  {
    key: "gdp",
    category: "economy",
    name: "PIB (US$ correntes)",
    nameEn: "GDP (current US$)",
    keywords: ["pib", "gdp", "produto interno bruto", "gross domestic product"],
    sources: {
      worldbank: "NY.GDP.MKTP.CD",
      imf: "NGDPD",
      ibge: 77827,
      eurostat: { dataset: "nama_10_gdp", params: "na_item=B1GQ&unit=CP_MEUR", label: "GDP at market prices", unit: "milhões de euros" },
    },
  },
  {
    key: "gdp_pc",
    category: "economy",
    name: "PIB per capita (US$ correntes)",
    nameEn: "GDP per capita (current US$)",
    keywords: ["pib per capita", "gdp per capita", "renda per capita", "per capita"],
    sources: {
      worldbank: "NY.GDP.PCAP.CD",
      imf: "NGDPDPC",
      ibge: 77823,
      eurostat: { dataset: "nama_10_pc", params: "na_item=B1GQ&unit=CP_EUR_HAB", label: "GDP per capita", unit: "euros por habitante" },
    },
  },
  {
    key: "gdp_growth",
    category: "economy",
    name: "Crescimento do PIB (% anual)",
    nameEn: "GDP growth (annual %)",
    keywords: ["crescimento do pib", "gdp growth", "crescimento economico", "economic growth", "pib real"],
    sources: { worldbank: "NY.GDP.MKTP.KD.ZG", imf: "NGDP_RPCH" },
  },
  {
    key: "gdp_ppp_pc",
    category: "economy",
    name: "PIB per capita, PPC (US$ internacionais correntes)",
    nameEn: "GDP per capita, PPP (current international $)",
    keywords: ["ppc", "ppp", "paridade do poder de compra", "purchasing power"],
    sources: { worldbank: "NY.GDP.PCAP.PP.CD", owid: "gdp-per-capita-worldbank" },
  },
  {
    key: "inflation",
    category: "economy",
    name: "Inflação, preços ao consumidor (% anual)",
    nameEn: "Inflation, consumer prices (annual %)",
    keywords: ["inflacao", "inflation", "precos", "prices", "ipc", "cpi"],
    sources: {
      worldbank: "FP.CPI.TOTL.ZG",
      imf: "PCPIPCH",
      eurostat: { dataset: "prc_hicp_aind", params: "coicop=CP00&unit=RCH_A_AVG", label: "HICP – taxa média anual", unit: "%" },
    },
  },
  {
    key: "unemployment",
    category: "economy",
    name: "Taxa de desemprego (% da força de trabalho)",
    nameEn: "Unemployment (% of labor force)",
    keywords: ["desemprego", "unemployment", "desocupacao", "emprego", "jobs", "mercado de trabalho", "labor"],
    sources: {
      worldbank: "SL.UEM.TOTL.ZS",
      imf: "LUR",
      eurostat: { dataset: "une_rt_a", params: "age=Y15-74&unit=PC_ACT&sex=T", label: "Desemprego 15–74 anos", unit: "% da força de trabalho" },
    },
  },
  {
    key: "gov_debt",
    category: "economy",
    name: "Dívida bruta do governo geral (% do PIB)",
    nameEn: "General government gross debt (% of GDP)",
    keywords: ["divida", "debt", "divida publica", "public debt", "governo"],
    sources: { imf: "GGXWDG_NGDP" },
  },
  {
    key: "current_account",
    category: "economy",
    name: "Saldo em conta corrente (% do PIB)",
    nameEn: "Current account balance (% of GDP)",
    keywords: ["conta corrente", "current account", "balanca de pagamentos"],
    sources: { worldbank: "BN.CAB.XOKA.GD.ZS", imf: "BCA_NGDPD" },
  },
  {
    key: "fdi",
    category: "economy",
    name: "Investimento estrangeiro direto, entradas líquidas (% do PIB)",
    nameEn: "Foreign direct investment, net inflows (% of GDP)",
    keywords: ["investimento estrangeiro", "fdi", "ide", "foreign investment"],
    sources: { worldbank: "BX.KLT.DINV.WD.GD.ZS" },
  },
  {
    key: "gini",
    category: "social",
    name: "Índice de Gini",
    nameEn: "Gini index",
    keywords: ["gini", "desigualdade", "inequality", "distribuicao de renda"],
    sources: { worldbank: "SI.POV.GINI" },
  },
  {
    key: "poverty",
    category: "social",
    name: "Pobreza extrema (% da população abaixo da linha internacional)",
    nameEn: "Poverty headcount ratio at international poverty line",
    keywords: ["pobreza", "poverty", "extrema pobreza", "linha de pobreza"],
    sources: { worldbank: "SI.POV.DDAY" },
  },

  // ---------------- Comércio exterior ----------------
  {
    key: "exports_gdp",
    category: "trade",
    name: "Exportações de bens e serviços (% do PIB)",
    nameEn: "Exports of goods and services (% of GDP)",
    keywords: ["exportacoes", "exports", "exportacao"],
    sources: { worldbank: "NE.EXP.GNFS.ZS" },
  },
  {
    key: "imports_gdp",
    category: "trade",
    name: "Importações de bens e serviços (% do PIB)",
    nameEn: "Imports of goods and services (% of GDP)",
    keywords: ["importacoes", "imports", "importacao"],
    sources: { worldbank: "NE.IMP.GNFS.ZS" },
  },
  {
    key: "exports_usd",
    category: "trade",
    name: "Exportações de bens e serviços (US$ correntes)",
    nameEn: "Exports of goods and services (current US$)",
    keywords: ["exportacoes", "exports", "valor exportado"],
    sources: { worldbank: "NE.EXP.GNFS.CD", ibge: 77825 },
  },
  {
    key: "imports_usd",
    category: "trade",
    name: "Importações de bens e serviços (US$ correntes)",
    nameEn: "Imports of goods and services (current US$)",
    keywords: ["importacoes", "imports", "valor importado"],
    sources: { worldbank: "NE.IMP.GNFS.CD", ibge: 77826 },
  },
  {
    key: "trade_gdp",
    category: "trade",
    name: "Comércio (% do PIB)",
    nameEn: "Trade (% of GDP)",
    keywords: ["comercio", "trade", "abertura comercial", "trade openness"],
    sources: { worldbank: "NE.TRD.GNFS.ZS" },
  },
  {
    key: "tourism",
    category: "trade",
    name: "Turismo internacional, chegadas",
    nameEn: "International tourism, arrivals",
    keywords: ["turismo", "tourism", "turistas", "tourists"],
    sources: { worldbank: "ST.INT.ARVL", ibge: 77818 },
  },

  // ---------------- Saúde ----------------
  {
    key: "life_exp",
    category: "health",
    name: "Expectativa de vida ao nascer (anos)",
    nameEn: "Life expectancy at birth (years)",
    keywords: ["expectativa de vida", "esperanca de vida", "life expectancy", "longevidade", "longevity"],
    sources: {
      worldbank: "SP.DYN.LE00.IN",
      owid: "life-expectancy",
      who: "WHOSIS_000001",
      whoFilter: "Dim1 eq 'SEX_BTSX'",
      ibge: 77830,
      eurostat: { dataset: "demo_mlexpec", params: "sex=T&age=Y_LT1&unit=YR", label: "Expectativa de vida (menos de 1 ano)", unit: "anos" },
    },
  },
  {
    key: "infant_mort",
    category: "health",
    name: "Mortalidade infantil (por mil nascidos vivos)",
    nameEn: "Infant mortality rate (per 1,000 live births)",
    keywords: ["mortalidade infantil", "infant mortality", "mortalidade"],
    sources: { worldbank: "SP.DYN.IMRT.IN", who: "MDG_0000000001", whoFilter: "Dim1 eq 'SEX_BTSX'" },
  },
  {
    key: "u5_mort",
    category: "health",
    name: "Mortalidade até 5 anos (por mil nascidos vivos)",
    nameEn: "Under-5 mortality rate (per 1,000 live births)",
    keywords: ["mortalidade na infancia", "under-5 mortality", "mortalidade", "criancas"],
    sources: { worldbank: "SH.DYN.MORT", who: "MDG_0000000007", whoFilter: "Dim1 eq 'SEX_BTSX'" },
  },
  {
    key: "maternal_mort",
    category: "health",
    name: "Mortalidade materna (por 100 mil nascidos vivos)",
    nameEn: "Maternal mortality ratio (per 100,000 live births)",
    keywords: ["mortalidade materna", "maternal mortality", "mortalidade"],
    sources: { worldbank: "SH.STA.MMRT" },
  },
  {
    key: "health_exp",
    category: "health",
    name: "Gasto corrente em saúde (% do PIB)",
    nameEn: "Current health expenditure (% of GDP)",
    keywords: ["gasto com saude", "health expenditure", "gasto em saude", "despesa saude"],
    sources: { worldbank: "SH.XPD.CHEX.GD.ZS", ibge: 77820 },
  },
  {
    key: "physicians",
    category: "health",
    name: "Médicos (por mil habitantes)",
    nameEn: "Physicians (per 1,000 people)",
    keywords: ["medicos", "physicians", "doctors"],
    sources: { worldbank: "SH.MED.PHYS.ZS" },
  },
  {
    key: "measles_imm",
    category: "health",
    name: "Vacinação contra sarampo (% das crianças de 12–23 meses)",
    nameEn: "Immunization, measles (% of children ages 12-23 months)",
    keywords: ["vacinacao", "vacina", "immunization", "vaccination", "sarampo", "measles"],
    sources: { worldbank: "SH.IMM.MEAS" },
  },
  {
    key: "undernourish",
    category: "health",
    name: "Prevalência de subnutrição (% da população)",
    nameEn: "Prevalence of undernourishment (% of population)",
    keywords: ["subnutricao", "fome", "hunger", "undernourishment", "desnutricao"],
    sources: { worldbank: "SN.ITK.DEFC.ZS", ibge: 77834 },
  },

  // ---------------- Educação ----------------
  {
    key: "literacy",
    category: "education",
    name: "Taxa de alfabetização, adultos (% 15+ anos)",
    nameEn: "Literacy rate, adult total (% of people ages 15 and above)",
    keywords: ["alfabetizacao", "literacy", "analfabetismo", "illiteracy"],
    sources: { worldbank: "SE.ADT.LITR.ZS", ibge: 77836 },
  },
  {
    key: "edu_exp",
    category: "education",
    name: "Gasto público em educação (% do PIB)",
    nameEn: "Government expenditure on education (% of GDP)",
    keywords: ["gasto com educacao", "education expenditure", "investimento em educacao"],
    sources: { worldbank: "SE.XPD.TOTL.GD.ZS", ibge: 77819 },
  },
  {
    key: "enroll_primary",
    category: "education",
    name: "Matrícula escolar, ensino primário (% bruta)",
    nameEn: "School enrollment, primary (% gross)",
    keywords: ["matricula", "enrollment", "ensino primario", "ensino fundamental", "primary school"],
    sources: { worldbank: "SE.PRM.ENRR" },
  },
  {
    key: "enroll_secondary",
    category: "education",
    name: "Matrícula escolar, ensino secundário (% bruta)",
    nameEn: "School enrollment, secondary (% gross)",
    keywords: ["matricula", "enrollment", "ensino medio", "secondary school"],
    sources: { worldbank: "SE.SEC.ENRR" },
  },
  {
    key: "enroll_tertiary",
    category: "education",
    name: "Matrícula escolar, ensino superior (% bruta)",
    nameEn: "School enrollment, tertiary (% gross)",
    keywords: ["matricula", "enrollment", "ensino superior", "universidade", "university", "tertiary"],
    sources: { worldbank: "SE.TER.ENRR" },
  },

  // ---------------- Meio ambiente ----------------
  {
    key: "co2_total",
    category: "environment",
    name: "Emissões anuais de CO₂",
    nameEn: "Annual CO₂ emissions",
    keywords: ["co2", "carbono", "carbon", "emissoes", "emissions", "dioxido de carbono"],
    sources: { owid: "annual-co2-emissions-per-country" },
  },
  {
    key: "co2_pc",
    category: "environment",
    name: "Emissões de CO₂ per capita",
    nameEn: "CO₂ emissions per capita",
    keywords: ["co2 per capita", "carbono per capita", "emissoes per capita", "co2", "carbon"],
    sources: { owid: "co-emissions-per-capita" },
  },
  {
    key: "ghg_total",
    category: "environment",
    name: "Emissões de gases de efeito estufa",
    nameEn: "Greenhouse gas emissions",
    keywords: ["gases de efeito estufa", "greenhouse", "ghg", "gee", "emissoes"],
    sources: {
      eurostat: {
        dataset: "env_air_gge",
        params: "src_crf=TOTX4_MEMO&airpol=GHG&unit=THS_T",
        label: "Emissões de GEE (total, excl. LULUCF)",
        unit: "mil toneladas CO₂e",
      },
    },
  },
  {
    key: "forest",
    category: "environment",
    name: "Área florestal (% da área terrestre)",
    nameEn: "Forest area (% of land area)",
    keywords: ["floresta", "forest", "desmatamento", "deforestation", "cobertura florestal"],
    sources: { worldbank: "AG.LND.FRST.ZS" },
  },
  {
    key: "protected",
    category: "environment",
    name: "Áreas protegidas terrestres e marinhas (% da área territorial)",
    nameEn: "Terrestrial and marine protected areas (% of total territorial area)",
    keywords: ["areas protegidas", "protected areas", "conservacao"],
    sources: { worldbank: "ER.PTD.TOTL.ZS" },
  },

  // ---------------- Agricultura ----------------
  {
    key: "agri_land",
    category: "agriculture",
    name: "Terras agrícolas (% da área terrestre)",
    nameEn: "Agricultural land (% of land area)",
    keywords: ["terras agricolas", "agricultural land", "area agricola"],
    sources: { worldbank: "AG.LND.AGRI.ZS" },
  },
  {
    key: "arable",
    category: "agriculture",
    name: "Terra arável (% da área terrestre)",
    nameEn: "Arable land (% of land area)",
    keywords: ["terra aravel", "arable land", "cultivo"],
    sources: { worldbank: "AG.LND.ARBL.ZS" },
  },
  {
    key: "cereal_prod",
    category: "agriculture",
    name: "Produção de cereais (toneladas)",
    nameEn: "Cereal production (metric tons)",
    keywords: ["producao agricola", "producao de cereais", "cereal production", "graos", "grains", "safra", "colheita", "agricultural production"],
    sources: { worldbank: "AG.PRD.CREL.MT" },
  },
  {
    key: "cereal_yield",
    category: "agriculture",
    name: "Rendimento de cereais (kg por hectare)",
    nameEn: "Cereal yield (kg per hectare)",
    keywords: ["produtividade agricola", "rendimento", "cereal yield", "yield"],
    sources: { worldbank: "AG.YLD.CREL.KG" },
  },
  {
    key: "food_index",
    category: "agriculture",
    name: "Índice de produção de alimentos (2014-2016 = 100)",
    nameEn: "Food production index (2014-2016 = 100)",
    keywords: ["producao de alimentos", "food production", "alimentos", "producao agricola"],
    sources: { worldbank: "AG.PRD.FOOD.XD" },
  },
  {
    key: "agri_va",
    category: "agriculture",
    name: "Agricultura, silvicultura e pesca, valor adicionado (% do PIB)",
    nameEn: "Agriculture, forestry, and fishing, value added (% of GDP)",
    keywords: ["agronegocio", "agribusiness", "valor adicionado", "agro pib"],
    sources: { worldbank: "NV.AGR.TOTL.ZS" },
  },
  {
    key: "agri_empl",
    category: "agriculture",
    name: "Emprego na agricultura (% do emprego total)",
    nameEn: "Employment in agriculture (% of total employment)",
    keywords: ["emprego agricola", "employment agriculture", "trabalho rural"],
    sources: { worldbank: "SL.AGR.EMPL.ZS" },
  },

  // ---------------- Energia ----------------
  {
    key: "electricity_access",
    category: "energy",
    name: "Acesso à eletricidade (% da população)",
    nameEn: "Access to electricity (% of population)",
    keywords: ["acesso a eletricidade", "electricity access", "eletricidade", "luz"],
    sources: { worldbank: "EG.ELC.ACCS.ZS" },
  },
  {
    key: "renewables_share",
    category: "energy",
    name: "Consumo de energia renovável (% do consumo final)",
    nameEn: "Renewable energy consumption (% of total final energy consumption)",
    keywords: ["energia renovavel", "renewable energy", "renovaveis", "renewables", "energia limpa"],
    sources: { worldbank: "EG.FEC.RNEW.ZS" },
  },
  {
    key: "renew_electricity",
    category: "energy",
    name: "Participação das renováveis na eletricidade",
    nameEn: "Share of electricity from renewables",
    keywords: ["eletricidade renovavel", "renewable electricity", "matriz eletrica", "energia renovavel"],
    sources: { owid: "share-electricity-renewables" },
  },
  {
    key: "energy_pc",
    category: "energy",
    name: "Consumo de energia primária per capita",
    nameEn: "Primary energy consumption per capita",
    keywords: ["consumo de energia", "energy consumption", "energia per capita", "energy use"],
    sources: { owid: "per-capita-energy-use" },
  },
  {
    key: "oil_prod",
    category: "energy",
    name: "Produção de petróleo",
    nameEn: "Oil production",
    keywords: ["petroleo", "oil", "producao de petroleo"],
    sources: { ibge: 77842 },
  },
  {
    key: "gas_prod",
    category: "energy",
    name: "Produção de gás natural",
    nameEn: "Natural gas production",
    keywords: ["gas natural", "natural gas"],
    sources: { ibge: 77841 },
  },

  // ---------------- Infraestrutura ----------------
  {
    key: "water",
    category: "infrastructure",
    name: "Acesso a serviços básicos de água potável (% da população)",
    nameEn: "People using at least basic drinking water services (% of population)",
    keywords: ["agua potavel", "drinking water", "agua", "water", "saneamento"],
    sources: { worldbank: "SH.H2O.BASW.ZS", ibge: 77832 },
  },
  {
    key: "sanitation",
    category: "infrastructure",
    name: "Acesso a saneamento básico (% da população)",
    nameEn: "People using at least basic sanitation services (% of population)",
    keywords: ["saneamento", "sanitation", "esgoto", "sewage"],
    sources: { worldbank: "SH.STA.BASS.ZS", ibge: 77833 },
  },
  {
    key: "air_passengers",
    category: "infrastructure",
    name: "Transporte aéreo, passageiros transportados",
    nameEn: "Air transport, passengers carried",
    keywords: ["transporte aereo", "air transport", "passageiros", "aviacao", "aviation"],
    sources: { worldbank: "IS.AIR.PSGR" },
  },

  // ---------------- Tecnologia ----------------
  {
    key: "internet",
    category: "technology",
    name: "Usuários de internet (% da população)",
    nameEn: "Individuals using the Internet (% of population)",
    keywords: ["internet", "usuarios de internet", "conectividade", "connectivity"],
    sources: { worldbank: "IT.NET.USER.ZS", ibge: 77857 },
  },
  {
    key: "mobile",
    category: "technology",
    name: "Assinaturas de telefonia móvel (por 100 pessoas)",
    nameEn: "Mobile cellular subscriptions (per 100 people)",
    keywords: ["celular", "telefonia movel", "mobile", "cellular"],
    sources: { worldbank: "IT.CEL.SETS.P2", ibge: 77854 },
  },
  {
    key: "broadband",
    category: "technology",
    name: "Assinaturas de banda larga fixa (por 100 pessoas)",
    nameEn: "Fixed broadband subscriptions (per 100 people)",
    keywords: ["banda larga", "broadband"],
    sources: { worldbank: "IT.NET.BBND.P2" },
  },
  {
    key: "rnd",
    category: "technology",
    name: "Gasto em pesquisa e desenvolvimento (% do PIB)",
    nameEn: "Research and development expenditure (% of GDP)",
    keywords: ["pesquisa e desenvolvimento", "p&d", "r&d", "research", "inovacao", "ciencia"],
    sources: { worldbank: "GB.XPD.RSDV.GD.ZS", ibge: 77821 },
  },
  {
    key: "hightech_exp",
    category: "technology",
    name: "Exportações de alta tecnologia (% das exportações de manufaturados)",
    nameEn: "High-technology exports (% of manufactured exports)",
    keywords: ["alta tecnologia", "high-tech", "high technology"],
    sources: { worldbank: "TX.VAL.TECH.MF.ZS" },
  },
  {
    key: "patents",
    category: "technology",
    name: "Pedidos de patente, residentes",
    nameEn: "Patent applications, residents",
    keywords: ["patentes", "patents", "propriedade intelectual"],
    sources: { worldbank: "IP.PAT.RESD" },
  },

  // ---------------- Desenvolvimento social ----------------
  {
    key: "hdi",
    category: "social",
    name: "Índice de Desenvolvimento Humano (IDH)",
    nameEn: "Human Development Index (HDI)",
    keywords: ["idh", "hdi", "desenvolvimento humano", "human development", "indice de desenvolvimento humano"],
    sources: { owid: "human-development-index", ibge: 77831 },
  },
  {
    key: "female_lfp",
    category: "social",
    name: "Participação feminina na força de trabalho (% 15+)",
    nameEn: "Labor force participation rate, female (% ages 15+)",
    keywords: ["mulheres", "trabalho feminino", "female labor", "genero", "gender"],
    sources: { worldbank: "SL.TLF.CACT.FE.ZS" },
  },
  {
    key: "women_parl",
    category: "social",
    name: "Mulheres no parlamento (% das cadeiras)",
    nameEn: "Proportion of seats held by women in national parliaments (%)",
    keywords: ["mulheres no parlamento", "women in parliament", "representacao feminina", "genero"],
    sources: { worldbank: "SG.GEN.PARL.ZS" },
  },
  {
    key: "homicides",
    category: "social",
    name: "Homicídios intencionais (por 100 mil pessoas)",
    nameEn: "Intentional homicides (per 100,000 people)",
    keywords: ["homicidios", "homicides", "violencia", "violence", "seguranca"],
    sources: { worldbank: "VC.IHR.PSRC.P5" },
  },
];

export const CONCEPT_BY_KEY = new Map(CONCEPTS.map((c) => [c.key, c]));

export function categoryName(id?: string) {
  return CATEGORIES.find((c) => c.id === id)?.name ?? "Outros";
}

export function categoryColor(id?: string) {
  return CATEGORIES.find((c) => c.id === id)?.color ?? "#9AA0A6";
}
