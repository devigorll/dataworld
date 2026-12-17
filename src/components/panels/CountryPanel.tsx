"use client";

import { ArrowLeft, ChevronRight, GitCompare, Plus, X } from "lucide-react";
import { useState } from "react";
import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { useApi } from "@/lib/client/api";
import { fmtArea, fmtNumber, INCOME_PT } from "@/lib/client/format";
import { useApp, type OpenDataset } from "@/lib/client/store";
import { countryByIso3 } from "@/lib/shared/countries";
import type { CategoryId, CountryProfile, SourceId } from "@/lib/shared/types";
import type { CountryFeature } from "../globe/GlobeView";
import { Button, cx, Empty, ErrorNote, Flag, SectionTitle, Skeleton } from "../ui";

interface Overview {
  concepts: {
    key: string;
    name: string;
    nameEn: string;
    sources: Partial<Record<"worldbank" | "owid" | "imf" | "who" | "ibge" | "eurostat", string | number>>;
    latest?: { year?: string; value?: number | null; available: boolean };
  }[];
  warnings: string[];
}

export const SOURCE_SHORT: Record<string, string> = {
  worldbank: "World Bank",
  owid: "OWID",
  imf: "FMI",
  who: "OMS",
  ibge: "IBGE",
  "ibge-sidra": "SIDRA",
  bcb: "BCB",
  eurostat: "Eurostat",
  oecd: "OCDE",
  "datagov-us": "Data.gov",
};

/** Build what the preview needs for a curated concept + chosen source. */
export function conceptDataset(key: string, source: SourceId): OpenDataset | null {
  const c = CONCEPTS.find((x) => x.key === key);
  if (!c) return null;
  const s = c.sources;
  const code =
    source === "worldbank"
      ? s.worldbank
      : source === "owid"
        ? s.owid
        : source === "imf"
          ? s.imf
          : source === "who"
            ? s.who
            : source === "ibge"
              ? s.ibge
              : source === "eurostat"
                ? s.eurostat?.dataset
                : undefined;
  if (!code) return null;
  const params = source === "who" ? s.whoFilter : source === "eurostat" ? s.eurostat?.params : undefined;
  return { ref: { source, code: String(code), params }, title: c.name, concept: c.key };
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 border-b border-line py-2">
      <dt className="eyebrow">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] text-fg" title={typeof children === "string" ? children : undefined}>
        {children || <span className="text-faint">—</span>}
      </dd>
    </div>
  );
}

function CategoryBlock({ iso3, category, open, onToggle }: { iso3: string; category: (typeof CATEGORIES)[number]; open: boolean; onToggle: () => void }) {
  const { openDataset, dataset } = useApp();
  const { data, error, loading, reload } = useApi<Overview>(open ? `/api/country/${iso3}/overview?category=${category.id}` : null);
  const count = CONCEPTS.filter((c) => c.category === category.id).length;
  return (
    <div className="border-b border-line">
      <button onClick={onToggle} aria-expanded={open} className="group flex w-full items-center gap-3 py-2.5 text-left">
        <span className="h-2 w-2 shrink-0" style={{ background: category.color }} />
        <span className="flex-1 text-[13.5px] text-fg">{category.name}</span>
        <span className="font-mono text-[10.5px] text-faint">{count}</span>
        <ChevronRight size={14} className={cx("text-faint transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <div className="animate-in pb-3">
          {loading && !data && (
            <div className="space-y-2">
              {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          )}
          {error && <ErrorNote message={error} onRetry={reload} />}
          {data?.warnings.map((w) => (
            <p key={w} className="mb-2 text-[11.5px] text-warn">
              {w} — os conjuntos abaixo continuam acessíveis pelas demais fontes.
            </p>
          ))}
          <ul className="space-y-px">
            {data?.concepts.map((c) => {
              const sources = (Object.entries(c.sources).filter(([, v]) => v !== undefined) as [SourceId, string][]).map(([k]) => k);
              const unavailableWb = c.latest && !c.latest.available && sources.length === 1 && sources[0] === "worldbank";
              const isOpen = dataset?.concept === c.key;
              return (
                <li
                  key={c.key}
                  className={cx("group border-l-2 bg-panel-2/40 px-3 py-2", isOpen ? "border-accent bg-panel-2" : "border-transparent hover:bg-panel-2")}
                >
                  <button
                    className="block w-full text-left disabled:cursor-not-allowed"
                    disabled={unavailableWb}
                    onClick={() => {
                      const d = conceptDataset(c.key, sources[0]);
                      if (d) openDataset(d);
                    }}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={cx("text-[12.5px] leading-snug", unavailableWb ? "text-faint" : "text-fg")}>{c.name}</span>
                      {c.latest?.available && (
                        <span className="tabular shrink-0 font-mono text-[12px] text-fg">
                          {fmtNumber(c.latest.value, { compact: true })}
                          <span className="ml-1 text-faint">{c.latest.year}</span>
                        </span>
                      )}
                    </div>
                  </button>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {sources.map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          const d = conceptDataset(c.key, s);
                          if (d) openDataset(d);
                        }}
                        className={cx(
                          "h-5 border px-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors",
                          isOpen && dataset?.ref.source === s ? "border-accent text-accent" : "border-line-strong text-muted hover:border-fg/50 hover:text-fg",
                        )}
                        title={`Abrir prévia: ${SOURCE_SHORT[s]}`}
                      >
                        {SOURCE_SHORT[s]}
                      </button>
                    ))}
                    {unavailableWb && <span className="text-[11px] text-faint">Sem dados para este país no World Bank</span>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] leading-relaxed text-faint">
            Valor mais recente não vazio do World Bank (WDI). Outras fontes podem ter períodos e metodologias diferentes.
          </p>
        </div>
      )}
    </div>
  );
}

export function CountryPanel({ iso3, features }: { iso3: string; features: Map<string, CountryFeature> }) {
  const { reset, compare, toggleCompare, setView, search, category, setCategory } = useApp();
  const { data, error, loading, reload } = useApi<CountryProfile>(`/api/country/${iso3}`);
  const ref = countryByIso3(iso3);
  const feat = features.get(iso3);
  const [showHistory, setShowHistory] = useState(false);
  const name = data?.name ?? ref?.name ?? feat?.properties.name_pt ?? iso3;
  const iso2 = data?.iso2 ?? ref?.iso2 ?? feat?.properties.iso2 ?? undefined;

  return (
    <div className="flex h-full flex-col" data-testid="country-panel">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <button onClick={reset} className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted hover:text-fg">
          <ArrowLeft size={13} /> Visão global
        </button>
        <span className="eyebrow">País selecionado</span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-8">
        <header className="animate-in pt-5" key={iso3}>
          <div className="flex items-start gap-4">
            <Flag iso2={iso2} title={name} className="mt-1 h-8 w-12" />
            <div className="min-w-0">
              <h2 className="text-[26px] font-medium leading-tight tracking-tight text-fg">{name}</h2>
              <p className="mt-0.5 truncate text-[12.5px] text-muted" title={feat?.properties.formal ?? undefined}>
                {feat?.properties.formal ?? ref?.nameEn}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <span className="border border-line-strong px-1.5 py-0.5">ISO3 {iso3}</span>
            {iso2 && <span className="border border-line-strong px-1.5 py-0.5">ISO2 {iso2}</span>}
          </div>
        </header>

        {error && (
          <div className="mt-4">
            <ErrorNote message={error} onRetry={reload} />
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-x-5">
          {loading && !data ? (
            Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="my-2 h-9" />)
          ) : (
            <>
              <Fact label="Capital">{data?.capital}</Fact>
              <Fact label="Continente">{data?.continent ?? feat?.properties.continent}</Fact>
              <Fact label="Região">{data?.subregion ?? data?.region}</Fact>
              <Fact label="Área">{data?.area ? fmtArea(data.area.value) : undefined}</Fact>
              <Fact label={`População${data?.population ? ` (${data.population.year})` : ""}`}>
                {data?.population ? fmtNumber(data.population.value) : undefined}
              </Fact>
              <Fact label="Moeda">{data?.currencies.map((c) => `${c.name} (${c.code})`).join(", ")}</Fact>
              <Fact label="Línguas">{data?.languages.join(", ")}</Fact>
              <Fact label="Renda (World Bank)">{data?.incomeLevel ? (INCOME_PT[data.incomeLevel] ?? data.incomeLevel) : undefined}</Fact>
            </>
          )}
        </dl>
        {data?.history && (
          <div className="mt-3">
            <p className={cx("text-[12.5px] leading-relaxed text-muted", !showHistory && "line-clamp-3")}>{data.history}</p>
            <button onClick={() => setShowHistory((s) => !s)} className="mt-1 font-mono text-[10.5px] uppercase tracking-wider text-faint hover:text-fg">
              {showHistory ? "Recolher" : "Ler histórico (IBGE)"}
            </button>
          </div>
        )}
        {data?.warnings.map((w) => (
          <p key={w} className="mt-2 text-[11.5px] text-warn">
            {w}
          </p>
        ))}
        {data && (
          <p className="mt-2 text-[11px] text-faint">
            Fontes do perfil:{" "}
            {data.sources.map((s, i) => (
              <span key={s.url}>
                {i > 0 && " · "}
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:text-fg hover:underline">
                  {s.label}
                </a>
              </span>
            ))}
            {data.population && <> · População: {data.population.source}</>}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => search(name, { countries: [iso3] })}>
            Buscar todos os conjuntos de {name}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setView("compare");
            }}
          >
            <GitCompare size={13} /> Comparar
          </Button>
        </div>
        {compare.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="eyebrow mr-1">Comparando com</span>
            {compare.map((c) => (
              <button
                key={c}
                onClick={() => toggleCompare(c)}
                className="inline-flex h-6 items-center gap-1.5 border border-accent-2/50 px-1.5 text-[11.5px] text-accent-2 hover:border-accent-2"
              >
                {countryByIso3(c)?.name ?? c} <X size={11} />
              </button>
            ))}
          </div>
        )}
        {compare.length === 0 && (
          <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-faint">
            <Plus size={12} /> Shift + clique no globo adiciona países para comparar.
          </p>
        )}

        <section className="mt-7">
          <SectionTitle right={<span className="font-mono text-[10.5px] text-faint">{CONCEPTS.length} indicadores verificados</span>}>
            Explorar conjuntos de dados
          </SectionTitle>
          <div>
            {CATEGORIES.map((cat) => (
              <CategoryBlock
                key={cat.id}
                iso3={iso3}
                category={cat}
                open={category === cat.id}
                onToggle={() => setCategory(category === cat.id ? null : (cat.id as CategoryId))}
              />
            ))}
          </div>
          {!CATEGORIES.length && <Empty title="Nenhuma categoria" />}
        </section>
      </div>
    </div>
  );
}
