# Fontes de dados

Levantamento feito em dezembro de 2026, testando cada endpoint ao vivo. Este arquivo é gerado a partir de `src/lib/server/connectors/registry.ts`, que também alimenta a aba **Fontes** do app.

| Fonte | Tipo de acesso | Autenticação | CORS no navegador | Formatos | Licença | Uso comercial | Ativa |
|---|---|---|---|---|---|---|---|
| [World Bank Open Data](https://data.worldbank.org/) | API de dados | Não exige | Sim | JSON, XML, CSV | CC BY 4.0 (maioria dos indicadores WDI) | sim | Sim |
| [Our World in Data](https://ourworldindata.org) | API de dados | Não exige | Sim | CSV, JSON, ZIP | CC BY 4.0 (exceto dados de terceiros com licença própria; CSV retorna 403 quando não redistribuível) | sim | Sim |
| [IMF DataMapper API](https://www.imf.org/en/Data) | API de dados | Não exige | Não (só pelo servidor) | JSON | Termos de copyright e uso do FMI — reutilização permitida com atribuição, verificar termos para uso comercial | verificar | Sim |
| [WHO GHO OData API](https://www.who.int/data/gho) | API de dados | Não exige | Não (só pelo servidor) | JSON | Política de dados da OMS — atribuição obrigatória; verificar termos para uso comercial | verificar | Sim |
| [IBGE · API de Países](https://paises.ibge.gov.br/) | API de dados | Não exige | Sim | JSON | Dados públicos do IBGE — reprodução permitida com citação da fonte | verificar | Sim |
| [IBGE · SIDRA (API de Agregados v3)](https://sidra.ibge.gov.br/) | API de dados | Não exige | Sim | JSON | Dados públicos do IBGE — reprodução permitida com citação da fonte | verificar | Sim |
| [Banco Central do Brasil · Dados Abertos (CKAN + SGS)](https://dadosabertos.bcb.gov.br) | Catálogo, API de dados | Não exige | Não (só pelo servidor) | JSON, CSV | ODbL (Open Data Commons Open Database License) — conforme metadados de cada conjunto | sim | Sim |
| [Eurostat · Statistics API](https://ec.europa.eu/eurostat) | API de dados, Catálogo | Não exige | Sim | JSON-stat, CSV, SDMX | CC BY 4.0 (política de reutilização da Comissão Europeia) | sim | Sim |
| [OECD Data Explorer · SDMX API](https://www.oecd.org/en/data.html) | Catálogo | Não exige | Sim | SDMX, CSV, JSON | Termos e condições da OCDE (reutilização com atribuição; alguns conjuntos têm restrições) | verificar | Sim |
| [Data.gov · Catalog API](https://data.gov/) | Catálogo | Chave opcional | Não (só pelo servidor) | CSV, JSON, XML, XLSX, ZIP, HTML | Varia por conjunto (muitos em domínio público dos EUA ou CC BY) | verificar | Sim |
| [FAOSTAT](https://www.fao.org/faostat/) | Download | Exige chave | Não (só pelo servidor) | CSV, ZIP | CC BY 4.0 (política de dados abertos da FAO) | sim | Não |
| [Portal Brasileiro de Dados Abertos (dados.gov.br)](https://dados.gov.br/) | Catálogo | Exige chave | Não (só pelo servidor) | CSV, JSON, XML, XLSX, ZIP | Varia por conjunto (em geral licenças abertas) | verificar | Não |

## Detalhes

### World Bank Open Data

- **Instituição:** Banco Mundial
- **Cobertura:** ≈217 economias + agregados regionais; ~1.500 indicadores WDI; séries anuais desde 1960
- **Limites:** Sem limite publicado; respostas lentas ou HTTP 502 ocasionais (observado em teste)
- **Documentação:** https://datahelpdesk.worldbank.org/knowledgebase/articles/889392
- **Termos:** https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets
- **Notas:** Consulta por país (ISO2/ISO3, vários separados por ;) e por período (date=AAAA:AAAA).

### Our World in Data

- **Instituição:** Global Change Data Lab / Univ. de Oxford
- **Cobertura:** Milhares de gráficos com séries por país (ISO3), muitas desde o século XIX
- **Limites:** Sem limite publicado
- **Documentação:** https://docs.owid.io/projects/etl/api/chart-api/
- **Termos:** https://ourworldindata.org/faqs#can-i-use-or-reproduce-your-data
- **Notas:** Chart API (CSV/metadata por slug) + Search API (v0.1.0). Filtro por país: country=~BRA~ARG com csvType=filtered.

### IMF DataMapper API

- **Instituição:** Fundo Monetário Internacional
- **Cobertura:** ≈130 indicadores (WEO, Fiscal Monitor e outros) para ~229 economias; inclui projeções
- **Limites:** Sem limite publicado
- **Documentação:** https://www.imf.org/external/datamapper/api/help
- **Termos:** https://www.imf.org/en/About/copyright-and-terms
- **Notas:** Sem CORS (consultado via servidor). Em teste, o filtro de país e de período no caminho/URL foi ignorado e a API retornou todos os países; o filtro é aplicado no servidor.

### WHO GHO OData API

- **Instituição:** Organização Mundial da Saúde
- **Cobertura:** ≈3.100 indicadores de saúde para os 194 Estados-membros, com recortes por sexo/idade/região
- **Limites:** Sem limite publicado
- **Documentação:** https://www.who.int/data/gho/info/gho-odata-api
- **Termos:** https://www.who.int/about/policies/publishing/data-policy
- **Notas:** OData v4 ($filter por SpatialDim/Dim1/TimeDim). Sem CORS no navegador: consultado via servidor.

### IBGE · API de Países

- **Instituição:** IBGE
- **Cobertura:** Todos os países (nomes em português); ~34 indicadores compilados de organismos internacionais
- **Limites:** Sem limite publicado
- **Documentação:** https://servicodados.ibge.gov.br/api/docs/paises
- **Termos:** https://www.ibge.gov.br/acesso-informacao/institucional/termos-de-uso.html
- **Notas:** Também fornece o perfil do país (capital, área, moedas, línguas, histórico) usado no painel.

### IBGE · SIDRA (API de Agregados v3)

- **Instituição:** IBGE
- **Cobertura:** Somente Brasil (Brasil, regiões, UFs, municípios); ~9.500 tabelas de ~70 pesquisas (Censo, PNAD, PIB, IPCA, agro...)
- **Limites:** Sem limite publicado; tabelas grandes podem exigir filtros
- **Documentação:** https://servicodados.ibge.gov.br/api/docs/agregados?versao=3
- **Termos:** https://www.ibge.gov.br/acesso-informacao/institucional/termos-de-uso.html
- **Notas:** A prévia usa o nível Brasil (N1), a primeira variável e as categorias padrão; para recortes, use a tabela no SIDRA.

### Banco Central do Brasil · Dados Abertos (CKAN + SGS)

- **Instituição:** Banco Central do Brasil
- **Cobertura:** Somente Brasil: séries temporais do SGS (juros, inflação, câmbio, atividade, crédito...) e demais conjuntos do BCB
- **Limites:** Sem limite publicado; séries diárias são limitadas a janelas de até 10 anos por consulta
- **Documentação:** https://dadosabertos.bcb.gov.br/dataset/sgs
- **Termos:** https://opendatacommons.org/licenses/odbl/
- **Notas:** O catálogo é um CKAN (package_search). Quando o conjunto aponta para a API SGS, a prévia consulta a série real.

### Eurostat · Statistics API

- **Instituição:** Eurostat (Comissão Europeia)
- **Cobertura:** UE-27, EFTA e países candidatos; milhares de conjuntos (catálogo TOC)
- **Limites:** Sem limite publicado; respostas muito grandes são processadas de forma assíncrona
- **Documentação:** https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-getting-started/api
- **Termos:** https://ec.europa.eu/eurostat/about-us/policies/copyright
- **Notas:** Prévia automática para indicadores do catálogo curado; demais conjuntos aparecem como catálogo com link para o Data Browser.

### OECD Data Explorer · SDMX API

- **Instituição:** OCDE
- **Cobertura:** 38 países-membros e parceiros selecionados; ~1.500 dataflows
- **Limites:** Há limite de requisições por IP para a API de dados (valor não confirmado nesta pesquisa); uso conservador com cache
- **Documentação:** https://www.oecd.org/en/data/insights/data-explainers/2024/09/api.html
- **Termos:** https://www.oecd.org/en/about/terms-conditions.html
- **Notas:** Integrado como catálogo de metadados (lista de dataflows SDMX). Consultas de dados exigem montar a chave de dimensões de cada dataflow, por isso o usuário é direcionado à estrutura e ao Data Explorer.

### Data.gov · Catalog API

- **Instituição:** Governo dos EUA (GSA)
- **Cobertura:** Somente Estados Unidos (federal, estadual e municipal); ~300 mil conjuntos
- **Limites:** DEMO_KEY: 30 req/h e 50 req/dia por IP (configure DATAGOV_API_KEY: 1.000 req/h)
- **Documentação:** https://resources.data.gov/catalog-api/
- **Notas:** A antiga API CKAN do catalog.data.gov respondeu 404 em teste; usamos a nova Catalog API v4 (metadados DCAT-US).

### FAOSTAT

- **Instituição:** FAO — Organização das Nações Unidas para Alimentação e Agricultura
- **Cobertura:** ≈245 países e territórios; produção agrícola, uso da terra, comércio, preços, emissões
- **Limites:** Não documentado publicamente
- **Documentação:** https://www.fao.org/faostat/en/docs/redoc-static.html
- **Termos:** https://www.fao.org/contact-us/terms/db-terms-of-use/en/
- **Notas:** A API (faostatservices.fao.org) respondeu HTTP 401 sem token: exige cadastro no Developer Portal. Dados de produção agrícola da FAO também aparecem via Our World in Data e World Bank (ex.: AG.PRD.CREL.MT).
- **Por que está desativada:** Exige token do FAOSTAT Developer Portal (não incluído).

### Portal Brasileiro de Dados Abertos (dados.gov.br)

- **Instituição:** Governo Federal do Brasil (CGU)
- **Cobertura:** Brasil — conjuntos de órgãos federais, estaduais e municipais
- **Limites:** Não documentado
- **Documentação:** https://www.gov.br/conecta/catalogo/apis/api-portal-de-dados-abertos
- **Notas:** A API pública (/dados/api/publico/conjuntos-dados) exige o cabeçalho chave-api-dados-abertos, obtido com login gov.br. Sem token não foi possível validar o formato da resposta, então a integração não foi ativada.
- **Por que está desativada:** Exige token gov.br (cabeçalho chave-api-dados-abertos).

## O que ainda não foi verificado

- **World Bank:** a API ficou instável durante o desenvolvimento (HTTP 502 e conexões penduradas). Por isso, 24 dos cerca de 64 códigos curados foram confirmados com valores reais do Brasil. Os demais vêm do índice oficial de indicadores WDI (`/v2/source/2/indicator`), e o painel mostra "sem dado recente" quando um código não retorna valores.
- **Formatos de link ainda não abertos:** o download CSV do World Bank (`api.worldbank.org/v2/en/indicator/{código}?downloadformat=csv`), a página do DataMapper do FMI por indicador e país, e a página de dataset do catalog.data.gov.
- **REST Countries v3.1** está descontinuada e não é usada. Os dados de país vêm do IBGE (API de Países) e do World Bank.
- O CKAN antigo do data.gov (`catalog.data.gov/api/3`) responde 404. Por isso, o conector usa a API v4 da GSA.
