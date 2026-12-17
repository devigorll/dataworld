"use client";

import { Check, Copy, Download, ExternalLink, FileText, LineChart, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CATEGORIES, categoryColor, categoryName } from "@/data/catalog";
import { qs, useApi } from "@/lib/client/api";
import { fmtDate } from "@/lib/client/format";
import { useApp } from "@/lib/client/store";
import { allCountries, countryByIso3 } from "@/lib/shared/countries";
import type { AccessType, CategoryId, DatasetResult, FileFormat, SearchResponse, SourceId } from "@/lib/shared/types";
import { AccessBadge, Button, cx, Empty, ErrorNote, Skeleton, Tag } from "../ui";
import { SOURCE_SHORT } from "./CountryPanel";
import { DownloadCsvButton } from "./DownloadCsvButton";

export function CopyButton({ text, label = "Copiar endereço da API" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        } catch {
          /* clipboard unavailable */
        }
      }}
      title={text}
    >
      {done ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
      {done ? "Copiado" : label}
    </Button>
  );
}

function Meta({ k, v }: { k: string; v?: React.ReactNode }) {
  if (!v) return null;
  return (
    <>
      <dt className="text-faint">{k}</dt>
      <dd className="min-w-0 truncate text-muted" title={typeof v === "string" ? v : undefined}>
        {v}
      </dd>
    </>
  );
}

export function ResultCard({ r, onPreview }: { r: DatasetResult; onPreview?: () => void }) {
  const countries = r.countries.map((c) => countryByIso3(c)?.name ?? c).join(", ");
  return (
    <article className="animate-in border-b border-line px-5 py-4 transition-colors hover:bg-panel-2/50" data-testid="result-card">
      <div className="flex flex-wrap items-center gap-1.5">
        <AccessBadge type={r.accessType} />
        <Tag>{SOURCE_SHORT[r.source] ?? r.sourceName}</Tag>
        {r.category && <Tag color={categoryColor(r.category)}>{categoryName(r.category)}</Tag>}
        {r.curated && <Tag className="text-accent">Verificado</Tag>}
      </div>
      <h3 className="mt-2 text-[14.5px] leading-snug text-fg">
        {r.title}
        {countries && <span className="text-muted"> — {countries}</span>}
      </h3>
      {r.description && <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{r.description}</p>}
      <dl className="mt-2.5 grid grid-cols-[96px_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
        <Meta k="Fonte" v={r.institution} />
        <Meta k={r.source === "ibge-sidra" ? "Tabela" : "Indicador"} v={r.code ? <span className="font-mono">{r.code}</span> : undefined} />
        <Meta k="País" v={countries || "Global / vários"} />
        <Meta k="Período" v={r.period ?? (r.accessType === "api" ? "Conforme a série retornada (veja a prévia)" : "Ver na fonte")} />
        <Meta k="Formato" v={r.formats.join(", ")} />
        <Meta k="Unidade" v={r.unit} />
        <Meta k="Atualização" v={fmtDate(r.lastUpdated)} />
        <Meta k="Licença" v={r.license ?? "Não informada pela fonte"} />
      </dl>
      <div className="-ml-2.5 mt-3 flex flex-wrap items-center gap-1">
        {r.series && onPreview && (
          <Button size="sm" variant="primary" className="ml-2.5 mr-1" onClick={onPreview}>
            <LineChart size={13} /> Acessar dados
          </Button>
        )}
        {r.links.source && (
          <a href={r.links.source} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="ghost" tabIndex={-1}>
              <ExternalLink size={13} /> Fonte original
            </Button>
          </a>
        )}
        {r.links.download && (
          <a href={r.links.download} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="ghost" tabIndex={-1}>
              <Download size={13} /> Baixar
            </Button>
          </a>
        )}
        {r.series && <DownloadCsvButton source={r.series.source} code={r.series.code} label="Baixar CSV" />}
        {r.links.docs && (
          <a href={r.links.docs} target="_blank" rel="noopener noreferrer">
            <Button size="sm" variant="ghost" tabIndex={-1}>
              <FileText size={13} /> Documentação
            </Button>
          </a>
        )}
        {r.links.api && <CopyButton text={r.links.api} />}
      </div>
    </article>
  );
}

const FORMATS: FileFormat[] = ["CSV", "JSON", "XML", "XLSX", "JSON-stat", "SDMX", "ZIP"];

function Select<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T | "";
  onChange: (v: T | "") => void;
  options: { value: T; label: string; count?: number }[];
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="eyebrow">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T | "")}
        className="h-8 min-w-0 border border-line-strong bg-panel px-2 text-[12.5px] text-fg focus:border-fg/50 focus:outline-none"
      >
        <option value="">Todos</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.count !== undefined ? ` (${o.count})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ResultsPanel() {
  const { query, filters, setFilters, openDataset, country } = useApp();
  const [showFilters, setShowFilters] = useState(true);
  const path = query
    ? `/api/search?${qs({ q: query, countries: filters.countries, category: filters.category, sources: filters.sources, access: filters.access, format: filters.format, from: filters.from, to: filters.to, limit: 12 })}`
    : null;
  const { data, error, loading, reload } = useApi<SearchResponse>(path);

  const failures = data?.statuses.filter((s) => !s.ok) ?? [];
  const countriesInQuery = data?.query.countries ?? [];
  const sourceOptions = useMemo(
    () => Object.entries(data?.facets.sources ?? {}).map(([k, n]) => ({ value: k as SourceId, label: SOURCE_SHORT[k] ?? k, count: n })),
    [data],
  );

  if (!query) return null;

  return (
    <div className="flex h-full flex-col" data-testid="results-panel">
      <div className="border-b border-line px-5 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="eyebrow">Resultados para</p>
            <h2 className="mt-1 truncate text-[17px] text-fg">“{query}”</h2>
          </div>
          <Button size="sm" variant={showFilters ? "subtle" : "ghost"} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            <SlidersHorizontal size={13} /> Filtros
          </Button>
        </div>
        {data && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] uppercase tracking-wider text-faint">
            {data.query.concepts[0] && <span>Indicador reconhecido ✓</span>}
            {countriesInQuery.map((c) => (
              <span key={c} className="text-accent">
                {countryByIso3(c)?.name ?? c}
              </span>
            ))}
            {data.query.category && <span>{categoryName(data.query.category)}</span>}
            {(filters.from || filters.to) && (
              <span>
                Período {filters.from ?? "…"}–{filters.to ?? "…"}
              </span>
            )}
          </div>
        )}

        {showFilters && (
          <div className="animate-in mt-3 grid grid-cols-2 gap-2.5 xl:grid-cols-3">
            <Select
              label="País"
              value={(filters.countries?.[0] as string) ?? ""}
              onChange={(v) => setFilters({ ...filters, countries: v ? [v] : [] })}
              options={[...(country ? [countryByIso3(country)!] : []), ...allCountries().filter((c) => c.iso3 !== country)].map((c) => ({
                value: c.iso3,
                label: c.name,
              }))}
            />
            <Select
              label="Categoria"
              value={filters.category ?? ""}
              onChange={(v) => setFilters({ ...filters, category: (v || undefined) as CategoryId | undefined })}
              options={CATEGORIES.map((c) => ({ value: c.id, label: c.name, count: data?.facets.categories[c.id] }))}
            />
            <Select
              label="Instituição"
              value={(filters.sources?.[0] as SourceId) ?? ""}
              onChange={(v) => setFilters({ ...filters, sources: v ? [v as SourceId] : undefined })}
              options={sourceOptions.length ? sourceOptions : Object.entries(SOURCE_SHORT).map(([k, v]) => ({ value: k as SourceId, label: v }))}
            />
            <Select
              label="Tipo de acesso"
              value={filters.access ?? ""}
              onChange={(v) => setFilters({ ...filters, access: (v || undefined) as AccessType | undefined })}
              options={[
                { value: "api" as AccessType, label: "API · dados", count: data?.facets.access.api },
                { value: "catalog" as AccessType, label: "Catálogo", count: data?.facets.access.catalog },
                { value: "download" as AccessType, label: "Download", count: data?.facets.access.download },
              ]}
            />
            <Select
              label="Formato"
              value={filters.format ?? ""}
              onChange={(v) => setFilters({ ...filters, format: (v || undefined) as FileFormat | undefined })}
              options={FORMATS.map((f) => ({ value: f, label: f, count: data?.facets.formats[f] }))}
            />
            <div className="flex flex-col gap-1">
              <span className="eyebrow">Período</span>
              <div className="flex items-center gap-1">
                {(["from", "to"] as const).map((k) => (
                  <input
                    key={k}
                    type="number"
                    inputMode="numeric"
                    min={1800}
                    max={2100}
                    placeholder={k === "from" ? "de" : "até"}
                    value={filters[k] ?? ""}
                    onChange={(e) => setFilters({ ...filters, [k]: e.target.value ? Number(e.target.value) : undefined })}
                    className="h-8 w-full min-w-0 border border-line-strong bg-panel px-2 text-[12.5px] text-fg focus:border-fg/50 focus:outline-none"
                    aria-label={k === "from" ? "Ano inicial" : "Ano final"}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        {(filters.countries?.length || filters.category || filters.sources?.length || filters.access || filters.format || filters.from || filters.to) && (
          <button
            onClick={() => setFilters({})}
            className="mt-2 inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-muted hover:text-fg"
          >
            <X size={11} /> Limpar filtros
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="space-y-px">
            <div className="flex items-center gap-2 px-5 py-3 font-mono text-[10.5px] uppercase tracking-wider text-faint">
              <span className="pulse h-1.5 w-1.5 rounded-full bg-accent" /> Consultando fontes em tempo real…
            </div>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2 px-5 py-4">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-16" />
              </div>
            ))}
          </div>
        )}
        {error && (
          <div className="p-5">
            <ErrorNote message={error} onRetry={reload} />
          </div>
        )}
        {data && !loading && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-2 font-mono text-[10.5px] uppercase tracking-wider text-faint">
              <span className="text-fg">{data.results.length} conjuntos</span>
              {data.statuses.map((s) => (
                <span key={s.source} title={s.error ?? `${s.count} resultados em ${s.ms} ms`} className={cx(!s.ok && "text-danger")}>
                  {SOURCE_SHORT[s.source]} {s.ok ? s.count : "×"}
                </span>
              ))}
            </div>
            {failures.length > 0 && (
              <div className="border-b border-line px-5 py-2 text-[11.5px] text-warn">
                {failures.map((f) => (
                  <p key={f.source}>
                    {SOURCE_SHORT[f.source]}: {f.error}
                  </p>
                ))}
              </div>
            )}
            {data.results.length === 0 ? (
              <div className="p-5">
                <Empty title="Nenhum conjunto encontrado com esses critérios.">
                  Tente termos mais gerais, remova filtros ou pesquise em inglês (muitas fontes indexam só em inglês).
                </Empty>
              </div>
            ) : (
              data.results.map((r) => (
                <ResultCard
                  key={r.id}
                  r={r}
                  onPreview={
                    r.series
                      ? () =>
                          openDataset({
                            ref: r.series!,
                            title: r.title,
                            result: r,
                            concept: r.concept,
                          })
                      : undefined
                  }
                />
              ))
            )}
            {data.results.some((r) => r.concept) && (
              <p className="px-5 py-4 text-[11.5px] leading-relaxed text-faint">
                O mesmo indicador pode aparecer em várias instituições com metodologias, unidades e períodos diferentes. Compare as notas de cada fonte antes de
                combinar séries.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
