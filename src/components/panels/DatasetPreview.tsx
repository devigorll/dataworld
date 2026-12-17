"use client";

import { ArrowLeft, BarChart3, Download, ExternalLink, FileText, LineChart as LineIcon, Plus, Quote, Star, Table2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CONCEPTS } from "@/data/catalog";
import { qs, useApi } from "@/lib/client/api";
import { fmtDate, fmtNumber } from "@/lib/client/format";
import { useApp, useFavorites, type OpenDataset } from "@/lib/client/store";
import { allCountries, countryByIso3 } from "@/lib/shared/countries";
import type { SeriesResponse, SourceId } from "@/lib/shared/types";
import { pivot, SeriesChart, SERIES_VARS } from "../charts/SeriesChart";
import { Button, cx, Empty, ErrorNote, Skeleton, Tag } from "../ui";
import { conceptDataset, SOURCE_SHORT } from "./CountryPanel";
import { DownloadCsvButton } from "./DownloadCsvButton";
import { CopyButton } from "./ResultsPanel";

/** Sources whose series are Brazil-only or not country-scoped. */
const NATIONAL: SourceId[] = ["ibge-sidra", "bcb"];

function toCsv(res: SeriesResponse) {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = ["entity,entity_name,period,value,unit,source,request_url"];
  for (const p of res.points) {
    lines.push([p.entity, p.entityName, p.period, p.value === null ? "" : String(p.value), res.unit ?? "", res.sourceName, res.requestUrl].map(esc).join(","));
  }
  return lines.join("\n");
}

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function citation(res: SeriesResponse) {
  const today = new Date().toLocaleDateString("pt-BR");
  const year = res.lastUpdated?.slice(0, 4) ?? new Date().getFullYear();
  const url = res.links.source ?? res.requestUrl;
  return `${res.sourceName} (${year}). ${res.title}${res.unit ? ` [${res.unit}]` : ""}. Disponível em: ${url}. Acesso em: ${today}.`;
}

export function DatasetPreview({ ds }: { ds: OpenDataset }) {
  const { country, compare, openDataset, toggleCompare, query } = useApp();
  const { isFav, toggle } = useFavorites();
  const [kind, setKind] = useState<"line" | "bar">("line");
  const [mode, setMode] = useState<"chart" | "table">("chart");
  const [range, setRange] = useState<{ from?: number; to?: number }>({});

  const national = NATIONAL.includes(ds.ref.source);
  const countries = useMemo(() => {
    if (national) return [];
    const base = country ? [country, ...compare] : ds.result?.countries.length ? ds.result.countries : compare;
    return [...new Set(base)].slice(0, 6);
  }, [national, country, compare, ds.result]);

  const path = `/api/series?${qs({ source: ds.ref.source, code: ds.ref.code, params: ds.ref.params, countries, from: range.from, to: range.to })}`;
  const needsCountry = !national && countries.length === 0;
  const { data, error, loading, reload } = useApi<SeriesResponse>(needsCountry ? null : path);
  const pv = useMemo(() => {
    if (!data) return null;
    const p = pivot(data.points, countries);
    // Show country names in Portuguese whatever language the source used.
    for (const e of p.entities) e.name = countryByIso3(e.id)?.name ?? e.name;
    return p;
  }, [data, countries]);
  const concept = ds.concept ? CONCEPTS.find((c) => c.key === ds.concept) : undefined;
  const alternatives = concept
    ? (["worldbank", "owid", "imf", "who", "ibge", "eurostat"] as SourceId[]).filter((s) => s !== ds.ref.source && conceptDataset(concept.key, s))
    : [];

  const stats = useMemo(() => {
    if (!pv || !pv.entities.length) return [];
    return pv.entities.map((e) => {
      const vals = pv.rows.filter((r) => r[e.id] !== null && r[e.id] !== undefined).map((r) => ({ p: String(r.period), v: Number(r[e.id]) }));
      const last = vals[vals.length - 1];
      const first = vals[0];
      return { e, last, first, n: vals.length, change: first && last && first.v !== 0 ? ((last.v - first.v) / Math.abs(first.v)) * 100 : undefined };
    });
  }, [pv]);

  return (
    <div className="flex h-full flex-col" data-testid="dataset-preview">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <button
          onClick={() => openDataset(null)}
          className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted hover:text-fg"
        >
          <ArrowLeft size={13} /> {query ? "Resultados" : "Voltar"}
        </button>
        <div className="flex items-center gap-1">
          <button
            onClick={() => toggle(ds)}
            aria-pressed={isFav(ds)}
            title={isFav(ds) ? "Remover dos salvos" : "Salvar conjunto"}
            className={cx("p-1.5", isFav(ds) ? "text-accent" : "text-muted hover:text-fg")}
          >
            <Star size={14} fill={isFav(ds) ? "currentColor" : "none"} />
          </button>
          <button onClick={() => openDataset(null)} aria-label="Fechar prévia" className="p-1.5 text-muted hover:text-fg">
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-8">
        <header className="animate-in pt-4" key={`${ds.ref.source}:${ds.ref.code}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Tag>{SOURCE_SHORT[ds.ref.source]}</Tag>
            <Tag className="font-mono normal-case">{ds.ref.code}</Tag>
            {data?.frequency && (
              <Tag>{{ annual: "Anual", monthly: "Mensal", quarterly: "Trimestral", daily: "Diária", other: "Irregular" }[data.frequency]}</Tag>
            )}
          </div>
          <h2 className="mt-2 text-[19px] leading-snug tracking-tight text-fg">{data?.title ?? ds.title}</h2>
          {data?.unit && <p className="mt-0.5 text-[12.5px] text-muted">Unidade: {data.unit}</p>}
        </header>

        {alternatives.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="eyebrow mr-1">Mesmo indicador em</span>
            {alternatives.map((s) => (
              <button
                key={s}
                onClick={() => openDataset(conceptDataset(concept!.key, s))}
                className="h-6 border border-line-strong px-2 font-mono text-[10.5px] uppercase tracking-wider text-muted hover:border-fg/50 hover:text-fg"
              >
                {SOURCE_SHORT[s]}
              </button>
            ))}
          </div>
        )}

        {!national && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="eyebrow mr-1">Países</span>
            {countries.map((c, i) => (
              <span key={c} className="inline-flex h-6 items-center gap-1.5 border border-line-strong px-1.5 text-[11.5px] text-fg">
                <span className="h-2 w-2 rounded-full" style={{ background: `var(${SERIES_VARS[i % SERIES_VARS.length]})` }} />
                {countryByIso3(c)?.name ?? c}
                {c !== country && (
                  <button onClick={() => toggleCompare(c)} aria-label={`Remover ${c}`} className="text-faint hover:text-fg">
                    <X size={11} />
                  </button>
                )}
              </span>
            ))}
            {countries.length < 6 && (
              <label className="inline-flex h-6 items-center gap-1 border border-dashed border-line-strong px-1.5 text-[11.5px] text-muted hover:text-fg">
                <Plus size={11} />
                <select
                  value=""
                  onChange={(e) => e.target.value && toggleCompare(e.target.value)}
                  className="w-24 bg-transparent focus:outline-none"
                  aria-label="Adicionar país à comparação"
                >
                  <option value="">Comparar</option>
                  {allCountries()
                    .filter((c) => !countries.includes(c.iso3))
                    .map((c) => (
                      <option key={c.iso3} value={c.iso3}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
        )}

        {needsCountry && (
          <div className="mt-5">
            <Empty title="Selecione um país no globo ou adicione um país acima para consultar esta série." />
          </div>
        )}

        {loading && (
          <div className="mt-5 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
            <Skeleton className="h-[240px]" />
          </div>
        )}
        {error && (
          <div className="mt-5">
            <ErrorNote message={`Não foi possível obter os dados da fonte: ${error}`} onRetry={reload} />
            <p className="mt-2 text-[12px] text-muted">
              Você ainda pode acessar o conjunto diretamente
              {ds.result?.links.source && (
                <>
                  {" "}
                  na{" "}
                  <a className="underline underline-offset-4 hover:text-fg" href={ds.result.links.source} target="_blank" rel="noopener noreferrer">
                    página da fonte
                  </a>
                </>
              )}
              .
            </p>
          </div>
        )}

        {data && !loading && pv && (
          <>
            {pv.rows.length === 0 ? (
              <div className="mt-5">
                <Empty title="A fonte respondeu, mas não há valores para os países e o período selecionados.">
                  Tente outro país, amplie o período ou use outra fonte para o mesmo indicador.
                </Empty>
              </div>
            ) : (
              <>
                <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-line py-3 sm:grid-cols-3">
                  {stats.slice(0, 3).map((s) => (
                    <div key={s.e.id} className="min-w-0">
                      <dt className="eyebrow flex items-center gap-1.5 truncate">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: `var(${SERIES_VARS[s.e.slot % SERIES_VARS.length]})` }} />
                        {s.e.name}
                      </dt>
                      <dd className="tabular mt-1 text-[22px] font-light leading-none tracking-tight text-fg">{fmtNumber(s.last?.v, { compact: true })}</dd>
                      <dd className="mt-1 font-mono text-[10.5px] text-faint">
                        {s.last?.p}
                        {s.change !== undefined && Number.isFinite(s.change) && (
                          <span className="ml-1.5">
                            {s.change >= 0 ? "+" : ""}
                            {fmtNumber(s.change)}% desde {s.first?.p}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <div className="flex border border-line-strong" role="tablist" aria-label="Modo de visualização">
                    <button
                      role="tab"
                      aria-selected={mode === "chart"}
                      onClick={() => setMode("chart")}
                      className={cx("flex h-7 items-center gap-1 px-2 text-[12px]", mode === "chart" ? "bg-panel-2 text-fg" : "text-muted")}
                    >
                      <LineIcon size={12} /> Gráfico
                    </button>
                    <button
                      role="tab"
                      aria-selected={mode === "table"}
                      onClick={() => setMode("table")}
                      className={cx(
                        "flex h-7 items-center gap-1 border-l border-line-strong px-2 text-[12px]",
                        mode === "table" ? "bg-panel-2 text-fg" : "text-muted",
                      )}
                    >
                      <Table2 size={12} /> Tabela
                    </button>
                  </div>
                  {mode === "chart" && (
                    <div className="flex border border-line-strong">
                      <button
                        aria-label="Linhas"
                        aria-pressed={kind === "line"}
                        onClick={() => setKind("line")}
                        className={cx("flex h-7 w-8 items-center justify-center", kind === "line" ? "bg-panel-2 text-fg" : "text-muted")}
                      >
                        <LineIcon size={13} />
                      </button>
                      <button
                        aria-label="Barras"
                        aria-pressed={kind === "bar"}
                        onClick={() => setKind("bar")}
                        className={cx(
                          "flex h-7 w-8 items-center justify-center border-l border-line-strong",
                          kind === "bar" ? "bg-panel-2 text-fg" : "text-muted",
                        )}
                      >
                        <BarChart3 size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3">
                  {mode === "chart" ? (
                    <SeriesChart data={pv} kind={kind} unit={data.unit} />
                  ) : (
                    <div className="max-h-[320px] overflow-auto border border-line">
                      <table className="w-full text-[12px]">
                        <thead className="sticky top-0 bg-panel-2">
                          <tr>
                            <th className="px-2 py-1.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-wider text-faint">Período</th>
                            {pv.entities.map((e) => (
                              <th key={e.id} className="px-2 py-1.5 text-right font-mono text-[10.5px] font-normal uppercase tracking-wider text-faint">
                                {e.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {[...pv.rows].reverse().map((r) => (
                            <tr key={String(r.period)} className="border-t border-line">
                              <td className="px-2 py-1 font-mono text-muted">{r.period}</td>
                              {pv.entities.map((e) => (
                                <td key={e.id} className="tabular px-2 py-1 text-right font-mono text-fg">
                                  {fmtNumber(r[e.id] as number | null)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2 text-[11.5px] text-muted">
                  <span className="eyebrow">Período</span>
                  {(["from", "to"] as const).map((k) => (
                    <input
                      key={k}
                      type="number"
                      placeholder={k === "from" ? String(pv.rows[0]?.period).slice(0, 4) : String(pv.rows[pv.rows.length - 1]?.period).slice(0, 4)}
                      value={range[k] ?? ""}
                      onChange={(e) => setRange((r) => ({ ...r, [k]: e.target.value ? Number(e.target.value) : undefined }))}
                      className="h-7 w-20 border border-line-strong bg-panel px-2 font-mono text-[12px] text-fg focus:outline-none"
                      aria-label={k === "from" ? "Ano inicial" : "Ano final"}
                    />
                  ))}
                  <span className="ml-auto font-mono text-[10.5px] text-faint">{data.points.filter((p) => p.value !== null).length} observações</span>
                </div>
              </>
            )}

            {countries.length > 1 && data.unit && (
              <p className="mt-3 border-l-2 border-warn/60 pl-3 text-[11.5px] leading-relaxed text-muted">
                Todos os países vêm da mesma fonte e do mesmo indicador ({SOURCE_SHORT[data.source]} · {ds.ref.code}), portanto com a mesma unidade e
                metodologia. Ainda assim, verifique quebras de série e anos sem dados antes de comparar.
              </p>
            )}

            {data.notes && data.notes.length > 0 && (
              <ul className="mt-3 space-y-1 text-[11.5px] leading-relaxed text-faint">
                {data.notes.map((n) => (
                  <li key={n}>· {n}</li>
                ))}
              </ul>
            )}

            <section className="mt-5 border-t border-line pt-4">
              <h3 className="eyebrow">Procedência</h3>
              <dl className="mt-2 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 text-[12px]">
                <dt className="text-faint">Fonte</dt>
                <dd className="text-muted">{data.sourceName}</dd>
                <dt className="text-faint">Atualização</dt>
                <dd className="text-muted">{fmtDate(data.lastUpdated) ?? "Não informada pela fonte"}</dd>
                <dt className="text-faint">Licença</dt>
                <dd className="text-muted">{data.license ?? "Não informada"}</dd>
                <dt className="text-faint">Requisição</dt>
                <dd className="break-all font-mono text-[11px] text-muted">{data.requestUrl}</dd>
              </dl>
              <div className="-ml-2.5 mt-3 flex flex-wrap gap-1">
                {data.links.source && (
                  <a href={data.links.source} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="ghost" tabIndex={-1}>
                      <ExternalLink size={13} /> Fonte original
                    </Button>
                  </a>
                )}
                {data.links.download && (
                  <a href={data.links.download} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="ghost" tabIndex={-1}>
                      <Download size={13} /> Arquivo completo
                    </Button>
                  </a>
                )}
                {data.links.docs && (
                  <a href={data.links.docs} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="ghost" tabIndex={-1}>
                      <FileText size={13} /> Documentação
                    </Button>
                  </a>
                )}
                <CopyButton text={data.requestUrl} />
                {data.points.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => download(`${ds.ref.source}_${ds.ref.code.replace(/[^\w.-]/g, "_")}.csv`, toCsv(data))}>
                    <Download size={13} /> Exportar prévia (CSV)
                  </Button>
                )}
                <DownloadCsvButton source={ds.ref.source} code={ds.ref.code} />
                <CopyButton text={citation(data)} label="Copiar citação" />
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-faint">
                <Quote size={11} className="mt-0.5 shrink-0" /> {citation(data)}
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
