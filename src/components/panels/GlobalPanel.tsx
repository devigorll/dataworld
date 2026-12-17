"use client";

import { ArrowUpRight, Star } from "lucide-react";
import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { useApp, useFavorites } from "@/lib/client/store";
import { ACCESS_META, SectionTitle } from "../ui";
import { SOURCE_SHORT } from "./CountryPanel";

const EXAMPLES = [
  "População do Brasil",
  "PIB da Alemanha",
  "Desemprego nos Estados Unidos",
  "Produção agrícola da Argentina",
  "Emissões de carbono da China",
  "Expectativa de vida no Japão",
  "Índice de desenvolvimento humano da Noruega",
  "Inflação Brasil x Argentina 2000-2024",
];

export function GlobalPanel({ countryCount, sourceCount }: { countryCount: number; sourceCount: number }) {
  const { search, openDataset } = useApp();
  const { favs, toggle } = useFavorites();
  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 pb-8 pt-6" data-testid="global-panel">
      <p className="eyebrow">Central global de dados abertos</p>
      <h1 className="mt-3 text-[30px] font-medium leading-[1.08] tracking-tight text-fg">Dados públicos do mundo inteiro, com procedência.</h1>
      <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
        Gire o globo e selecione um país, ou pesquise um indicador. A plataforma consulta as fontes originais em tempo real e mostra de onde cada número vem,
        sem armazenar as bases.
      </p>

      <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5">
        <div>
          <dt className="eyebrow">Fontes conectadas</dt>
          <dd className="tabular mt-1 text-[34px] font-light leading-none tracking-tight text-fg">{sourceCount}</dd>
        </div>
        <div>
          <dt className="eyebrow">Países e territórios</dt>
          <dd className="tabular mt-1 text-[34px] font-light leading-none tracking-tight text-fg">{countryCount || "—"}</dd>
        </div>
        <div>
          <dt className="eyebrow">Indicadores curados</dt>
          <dd className="tabular mt-1 text-[34px] font-light leading-none tracking-tight text-fg">{CONCEPTS.length}</dd>
        </div>
        <div>
          <dt className="eyebrow">Categorias</dt>
          <dd className="tabular mt-1 text-[34px] font-light leading-none tracking-tight text-fg">{CATEGORIES.length}</dd>
        </div>
      </dl>

      <section className="mt-6">
        <SectionTitle>Comece por aqui</SectionTitle>
        <ul className="mt-1">
          {EXAMPLES.map((q) => (
            <li key={q}>
              <button
                onClick={() => search(q)}
                className="group flex w-full items-center justify-between gap-2 border-b border-line py-2 text-left text-[13px] text-muted transition-colors hover:text-fg"
              >
                {q}
                <ArrowUpRight
                  size={13}
                  className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-fg"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {favs.length > 0 && (
        <section className="mt-6">
          <SectionTitle>Salvos</SectionTitle>
          <ul className="mt-1">
            {favs.map((f) => (
              <li key={`${f.ref.source}:${f.ref.code}:${f.ref.params}`} className="flex items-center gap-2 border-b border-line py-2">
                <button onClick={() => openDataset(f)} className="flex-1 truncate text-left text-[13px] text-muted hover:text-fg">
                  {f.title}
                  <span className="ml-2 font-mono text-[10px] uppercase tracking-wider text-faint">{SOURCE_SHORT[f.ref.source]}</span>
                </button>
                <button onClick={() => toggle(f)} aria-label="Remover dos salvos" className="text-accent hover:text-fg">
                  <Star size={13} fill="currentColor" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <SectionTitle>Tipos de acesso</SectionTitle>
        <ul className="mt-2 space-y-2.5">
          {Object.entries(ACCESS_META).map(([k, m]) => (
            <li key={k} className="flex gap-3 text-[12.5px]">
              <span className={`mt-0.5 h-fit shrink-0 border px-1.5 font-mono text-[10px] uppercase tracking-wider ${m.cls}`}>{m.label}</span>
              <span className="text-muted">{m.hint}.</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <SectionTitle>Atalhos</SectionTitle>
        <ul className="mt-2 space-y-1.5 text-[12.5px] text-muted">
          <li>
            <kbd className="mr-2 border border-line-strong px-1 font-mono text-[10.5px]">/</kbd> pesquisar
          </li>
          <li>
            <kbd className="mr-2 border border-line-strong px-1 font-mono text-[10.5px]">Shift</kbd>+ clique no globo: adicionar à comparação
          </li>
          <li>
            <kbd className="mr-2 border border-line-strong px-1 font-mono text-[10.5px]">Esc</kbd> voltar à visão global
          </li>
        </ul>
      </section>
    </div>
  );
}
