# World Data Hub

Uma central para descobrir dados públicos do mundo inteiro. Você gira um globo 3D, escolhe um país (ou pesquisa em linguagem natural, como "PIB da Alemanha 2000-2020") e a plataforma consulta as fontes oficiais em tempo real. Cada número mostra de onde veio, sob qual licença e como baixar o original.

Não há banco de dados próprio: o servidor funciona como um agregador. Ele consulta APIs públicas, guarda as respostas num cache temporário em memória e devolve tudo com a procedência.

## O que tem

- **Globo 3D** (react-globe.gl e Natural Earth). Tem destaque ao passar o cursor, seleção, comparação com Shift + clique, voo de câmera e botão para voltar à visão global.
- **Painel do país**: bandeira, nome oficial, capital, continente, região, ISO, população, moeda, área, línguas e renda. Os dados vêm do IBGE e do World Bank. Inclui 11 categorias de conjuntos de dados com o último valor de cada indicador.
- **Busca interpretada**: reconhece indicador, países, categoria e período. Mostra fontes alternativas e permite filtrar por país, categoria, instituição, período, formato e tipo de acesso.
- **Resultados com procedência**: categoria, fonte, código do indicador, país, período, formato, última atualização e licença. As ações são fonte original, acessar dados, baixar, documentação e copiar o endereço da API.
- **Prévia** em gráfico e tabela, sempre com dados reais da API. Inclui exportação para CSV, citação e as mesmas séries em outras fontes.
- **Comparação entre países**, sempre na mesma fonte e com o mesmo indicador. Ela avisa quando a comparação não é válida.
- **Tipos de acesso separados**: *API de dados* (séries consultáveis), *Catálogo* (metadados e links) e *Download* (arquivo direto).
- Tema escuro (padrão) e claro, layout desktop e mobile, favoritos, links compartilháveis e estados de carregamento, erro, timeout e vazio.

## Fontes

World Bank, Our World in Data, FMI (DataMapper), OMS (GHO), IBGE (API de Países e SIDRA), Banco Central do Brasil (SGS e catálogo CKAN), Eurostat, OCDE (catálogo SDMX) e data.gov (catálogo). FAOSTAT e dados.gov.br aparecem documentadas, mas desativadas, porque exigem chave. Os detalhes, verificados um a um, estão em [docs/SOURCES.md](docs/SOURCES.md).

## Rodando

```bash
npm install
npm run dev          # http://localhost:3000
```

Variáveis opcionais estão em `.env.example`. As chaves ficam só no servidor e nunca vão para o navegador.

## Verificações

```bash
npm run typecheck
npm run lint
npm test             # testes unitários (Vitest)
npm run build
npm run start:mock   # app sem rede, com respostas reais gravadas em tests/e2e/fixtures.json
```

A arquitetura está descrita em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
