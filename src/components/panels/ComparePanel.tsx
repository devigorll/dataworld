"use client";

import { X } from "lucide-react";
import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { useApp } from "@/lib/client/store";
import { allCountries, countryByIso3 } from "@/lib/shared/countries";
import type { SourceId } from "@/lib/shared/types";
import { SERIES_VARS } from "../charts/SeriesChart";
import { Empty, SectionTitle } from "../ui";
import { conceptDataset, SOURCE_SHORT } from "./CountryPanel";

const EUROPE = new Set(
  "AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE ISL LIE NOR CHE MNE MKD ALB SRB TUR BIH UKR MDA GEO".split(
    " ",
  ),
);

/** Sources able to provide this concept for *every* selected country (same method & unit for all). */
function commonSources(conceptKey: string, countries: string[]): SourceId[] {
  const c = CONCEPTS.find((x) => x.key === conceptKey);
  if (!c) return [];
  const out: SourceId[] = [];
  if (c.sources.worldbank) out.push("worldbank");
  if (c.sources.owid) out.push("owid");
  if (c.sources.imf) out.push("imf");
  if (c.sources.who) out.push("who");
  if (c.sources.ibge) out.push("ibge");
  if (c.sources.eurostat && countries.every((x) => EUROPE.has(x))) out.push("eurostat");
  return out;
}

export function ComparePanel() {
  const { country, compare, toggleCompare, selectCountry, openDataset, dataset } = useApp();
  const selected = [country, ...compare].filter(Boolean) as string[];

  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 pb-8 pt-4" data-testid="compare-panel">
      <p className="eyebrow">Comparação entre países</p>
      <h2 className="mt-1 text-[19px] tracking-tight text-fg">Compare indicadores equivalentes</h2>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
        Cada comparação usa uma única fonte para todos os países, garantindo mesma unidade e metodologia. Quando um indicador existe em várias instituições,
        você escolhe qual usar — séries de fontes diferentes não são misturadas no mesmo gráfico.
      </p>

      <section className="mt-5">
        <SectionTitle>1 · Países ({selected.length}/6)</SectionTitle>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selected.map((c, i) => (
            <span key={c} className="inline-flex h-7 items-center gap-1.5 border border-line-strong px-2 text-[12px] text-fg">
              <span className="h-2 w-2 rounded-full" style={{ background: `var(${SERIES_VARS[i % SERIES_VARS.length]})` }} />
              {countryByIso3(c)?.name ?? c}
              <button
                onClick={() => (c === country ? selectCountry(compare[0] ?? null) : toggleCompare(c))}
                aria-label={`Remover ${c}`}
                className="text-faint hover:text-fg"
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {selected.length < 6 && (
            <select
              value=""
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                if (!country) selectCountry(v);
                else toggleCompare(v);
              }}
              className="h-7 border border-dashed border-line-strong bg-panel px-2 text-[12px] text-muted focus:outline-none"
              aria-label="Adicionar país"
            >
              <option value="">+ Adicionar país</option>
              {allCountries()
                .filter((c) => !selected.includes(c.iso3))
                .map((c) => (
                  <option key={c.iso3} value={c.iso3}>
                    {c.name}
                  </option>
                ))}
            </select>
          )}
        </div>
        <p className="mt-2 text-[11.5px] text-faint">Dica: com esta aba aberta, clicar no globo adiciona o país à comparação.</p>
      </section>

      <section className="mt-6">
        <SectionTitle>2 · Indicador e fonte</SectionTitle>
        {selected.length < 2 ? (
          <div className="mt-3">
            <Empty title="Adicione pelo menos dois países." />
          </div>
        ) : (
          <div className="mt-1">
            {CATEGORIES.map((cat) => {
              const items = CONCEPTS.filter((c) => c.category === cat.id);
              return (
                <details key={cat.id} className="group border-b border-line" open={cat.id === "economy"}>
                  <summary className="flex cursor-pointer list-none items-center gap-2 py-2 text-[13px] text-fg">
                    <span className="h-2 w-2" style={{ background: cat.color }} />
                    {cat.name}
                  </summary>
                  <ul className="pb-2">
                    {items.map((c) => {
                      const srcs = commonSources(c.key, selected);
                      return (
                        <li key={c.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 pl-4">
                          <span className="min-w-0 flex-1 text-[12.5px] text-muted">{c.name}</span>
                          {srcs.length === 0 && <span className="text-[11px] text-faint">Sem fonte comum a todos os países</span>}
                          {srcs.map((s) => {
                            const active = dataset?.concept === c.key && dataset.ref.source === s;
                            return (
                              <button
                                key={s}
                                onClick={() => openDataset(conceptDataset(c.key, s))}
                                className={
                                  "h-5 border px-1.5 font-mono text-[10px] uppercase tracking-wider " +
                                  (active ? "border-accent text-accent" : "border-line-strong text-muted hover:border-fg/50 hover:text-fg")
                                }
                              >
                                {SOURCE_SHORT[s]}
                              </button>
                            );
                          })}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
