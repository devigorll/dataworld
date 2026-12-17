# Arquitetura

```
navegador (Next.js, React)            servidor (rotas /api)                 fontes públicas
┌───────────────────────┐   fetch   ┌───────────────────────────┐  HTTP  ┌──────────────────┐
│ Globo, painéis, busca │ ───────▶ │ search · series · country │ ─────▶ │ World Bank, OWID │
│ prévia, comparação    │ ◀─────── │ sources · status          │ ◀───── │ FMI, OMS, IBGE…  │
└───────────────────────┘   JSON    │ cache TTL+LRU em memória  │        └──────────────────┘
                                    └───────────────────────────┘
```

## Por que tudo passa pelo servidor

- **CORS**: OMS, FMI, CKAN do BCB e data.gov não aceitam chamadas do navegador.
- **Chaves**: as chaves (por exemplo `DATAGOV_API_KEY`) ficam só no servidor.
- **Resiliência**: timeout por fonte, uma nova tentativa em erros 5xx, 429 ou de rede, deduplicação de chamadas simultâneas e cache com TTL.
- **Normalização**: toda fonte devolve os mesmos tipos (`DatasetResult`, `SeriesResponse`).

## Pastas

| Caminho | Papel |
|---|---|
| `src/lib/shared/` | Tipos, países (ISO, nomes, apelidos) e o interpretador da busca (`parseQuery`) |
| `src/data/catalog.ts` | As 11 categorias e cerca de 70 conceitos curados. Cada um aponta para os códigos de cada fonte |
| `src/lib/server/connectors/` | Um conector por fonte, com `info`, `search`, `series` e `ping` |
| `src/lib/server/search.ts` | Busca em todas as fontes em paralelo, com status por fonte, facetas e filtros |
| `src/lib/server/country.ts` | Perfil do país e visão por categoria (últimos valores) |
| `src/app/api/*` | Rotas HTTP com cabeçalhos de cache |
| `src/components/` | Globo, painéis, gráficos e componentes de interface |
| `public/geo/` | Fronteiras do Natural Earth (domínio público), em 50m para o preenchimento, as fronteiras e a interação (110m mantido como alternativa leve) |

## Como adicionar uma fonte

1. Crie `src/lib/server/connectors/<fonte>.ts` implementando `Connector`. Preencha `info` (autenticação, CORS, limites, licença, formatos e cobertura) com dados verificados.
2. Registre o conector em `registry.ts`.
3. Se a fonte tiver séries, mapeie os códigos dela nos conceitos de `catalog.ts`.

Regra principal: só use URLs e endpoints verificados. Um catálogo nunca é apresentado como API de dados.

## Testes

- `tests/*.test.ts`: interpretador de busca, CSV e ordem das cores por país.
- `tests/e2e/mock-upstream.mjs`: substitui o `fetch` do servidor por respostas reais gravadas. Qualquer URL sem resposta gravada falha como uma queda de rede, o que também exercita os estados de erro.
