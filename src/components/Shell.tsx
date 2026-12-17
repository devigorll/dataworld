"use client";

import { ChevronLeft, ChevronRight, Database, GitCompare, Globe2, Moon, RotateCcw, Search, Sun, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { useApi } from "@/lib/client/api";
import { useApp, type View } from "@/lib/client/store";
import type { CountryFeature } from "./globe/GlobeView";
import { ComparePanel } from "./panels/ComparePanel";
import { CountryPanel, SOURCE_SHORT } from "./panels/CountryPanel";
import { DatasetPreview } from "./panels/DatasetPreview";
import { GlobalPanel } from "./panels/GlobalPanel";
import { ResultsPanel } from "./panels/ResultsPanel";
import { SourcesPanel, type StatusResponse } from "./panels/SourcesPanel";
import { SearchBox } from "./SearchBox";
import { cx, Flag } from "./ui";

const GlobeView = dynamic(() => import("./globe/GlobeView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <span className="eyebrow pulse">Carregando globo…</span>
    </div>
  ),
});

const SOURCE_COUNT = 10;

function useIsDesktop() {
  const [desktop, setDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

function useGeo() {
  const [geo, setGeo] = useState<{ features: CountryFeature[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/geo/countries-50m.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((a) => setGeo({ features: a.features }))
      .catch(() => setError("Não foi possível carregar a geometria dos países."));
  }, []);
  return { geo, error };
}

function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the theme applied by the pre-paint script
    setTheme((document.documentElement.dataset.theme as "dark" | "light") ?? "dark");
  }, []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      onClick={() => {
        document.documentElement.dataset.theme = next;
        localStorage.setItem("wdh-theme", next);
        setTheme(next);
      }}
      className="flex h-9 w-9 items-center justify-center border border-line-strong text-muted hover:border-fg/40 hover:text-fg"
      aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
      title={theme === "dark" ? "Tema claro" : "Tema escuro"}
    >
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}

type Accent = "blue" | "red";
const ACCENTS: { id: Accent; label: string }[] = [
  { id: "blue", label: "Azul" },
  { id: "red", label: "Vermelho" },
];

/** Accent colour preference (blue / red). Stored next to the theme and applied before paint. */
function AccentToggle() {
  const [accent, setAccent] = useState<Accent>("blue");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the accent applied by the pre-paint script
    setAccent(document.documentElement.dataset.accent === "red" ? "red" : "blue");
  }, []);
  return (
    <div className="flex h-9 border border-line-strong" role="radiogroup" aria-label="Cor de destaque">
      {ACCENTS.map((a, i) => (
        <button
          key={a.id}
          role="radio"
          aria-checked={accent === a.id}
          onClick={() => {
            document.documentElement.dataset.accent = a.id;
            localStorage.setItem("wdh-accent", a.id);
            setAccent(a.id);
          }}
          className={cx(
            "group flex w-6 items-center justify-center transition-colors sm:w-8",
            i > 0 && "border-l border-line-strong",
            accent === a.id ? "bg-panel-2" : "hover:bg-panel-2",
          )}
          aria-label={`Destaque ${a.label.toLowerCase()}`}
          title={`Cor de destaque: ${a.label.toLowerCase()}`}
        >
          <span
            data-accent-swatch={a.id}
            className={cx(
              "h-2.5 w-2.5 rounded-full transition-[opacity,box-shadow]",
              accent === a.id ? "opacity-100 ring-1 ring-fg/50 ring-offset-2 ring-offset-panel-2" : "opacity-60 group-hover:opacity-100",
            )}
          />
        </button>
      ))}
    </div>
  );
}

type PanelState = { left: boolean; right: boolean };
const PANELS_KEY = "wdh-panels";

/** Open / closed state of the two desktop side panels, remembered between visits. */
function usePanels() {
  const [panels, setPanels] = useState<PanelState>({ left: true, right: true });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PANELS_KEY) ?? "null") as Partial<PanelState> | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved layout after hydration
      if (saved) setPanels({ left: saved.left !== false, right: saved.right !== false });
    } catch {
      /* ignore malformed storage */
    }
  }, []);
  const toggle = (side: keyof PanelState) =>
    setPanels((p) => {
      const next = { ...p, [side]: !p[side] };
      try {
        localStorage.setItem(PANELS_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  return { panels, toggle };
}

/** Discreet arrow tab on the inner edge of a side panel; collapses / expands it. */
function PanelToggle({ side, open, onToggle }: { side: "left" | "right"; open: boolean; onToggle: () => void }) {
  const label = `${open ? "Recolher" : "Expandir"} painel ${side === "left" ? "esquerdo" : "direito"}`;
  const pointsLeft = side === "left" ? open : !open;
  return (
    <button
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={`panel-${side}`}
      aria-label={label}
      title={label}
      className={cx(
        "absolute top-1/2 z-20 flex h-12 w-5 -translate-y-1/2 items-center justify-center border border-line-strong bg-panel/85 text-muted backdrop-blur transition-colors hover:bg-panel-2 hover:text-fg",
        side === "left" ? "left-0 border-l-0" : "right-0 border-r-0",
      )}
    >
      {pointsLeft ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
    </button>
  );
}

function NavTabs() {
  const { view, setView } = useApp();
  const tabs: { id: View; label: string; icon: React.ReactNode }[] = [
    { id: "explore", label: "Explorar", icon: <Globe2 size={14} /> },
    { id: "compare", label: "Comparar", icon: <GitCompare size={14} /> },
    { id: "sources", label: "Fontes", icon: <Database size={14} /> },
  ];
  return (
    <nav className="flex h-9 border border-line-strong" aria-label="Seções">
      {tabs.map((t, i) => (
        <button
          key={t.id}
          onClick={() => setView(t.id)}
          aria-current={view === t.id ? "page" : undefined}
          className={cx(
            "flex items-center gap-1.5 px-3 text-[12.5px] transition-colors",
            i > 0 && "border-l border-line-strong",
            view === t.id ? "bg-panel-2 text-fg" : "text-muted hover:text-fg",
          )}
        >
          {t.icon}
          <span className="hidden xl:inline">{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

function DiscoverPanel() {
  const { search, country } = useApp();
  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 pb-8 pt-4" data-testid="discover-panel">
      <p className="eyebrow">Descobrir por tema</p>
      <h2 className="mt-1 text-[19px] tracking-tight text-fg">Categorias</h2>
      <p className="mt-1 text-[12.5px] text-muted">
        {country ? "Busque um tema no país selecionado ou em todas as fontes." : "Escolha um tema para pesquisar em todas as fontes conectadas."}
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-px bg-line sm:grid-cols-2 [&>li:last-child:nth-child(odd)]:sm:col-span-2">
        {CATEGORIES.map((c) => {
          const n = CONCEPTS.filter((x) => x.category === c.id).length;
          return (
            <li key={c.id} className="bg-panel">
              <button
                onClick={() => search(c.name, { category: c.id, countries: country ? [country] : [] })}
                className="group flex h-full w-full flex-col items-start gap-2 p-4 text-left hover:bg-panel-2"
              >
                <span className="h-1 w-6" style={{ background: c.color }} />
                <span className="text-[13.5px] text-fg">{c.name}</span>
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-faint">{n} indicadores curados</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StatusTicker() {
  const { data, loading } = useApi<StatusResponse>("/api/status");
  const up = data?.results.filter((r) => r.ok).length ?? 0;
  return (
    <footer
      className="flex h-8 shrink-0 items-center gap-4 overflow-x-auto border-t border-line bg-elev px-4 font-mono text-[10.5px] uppercase tracking-wider text-faint"
      aria-label="Status das fontes"
    >
      <span className="flex shrink-0 items-center gap-1.5">
        <span className={cx("h-1.5 w-1.5 rounded-full", loading ? "pulse bg-faint" : up === data?.results.length ? "bg-ok" : "bg-warn")} />
        {loading ? "Verificando fontes" : `${up}/${data?.results.length ?? 0} fontes online`}
      </span>
      {data?.results.map((r) => (
        <span key={r.source} className={cx("shrink-0", !r.ok && "text-danger")} title={r.error}>
          {SOURCE_SHORT[r.source]} {r.ok ? `${r.ms}ms` : "off"}
        </span>
      ))}
      <span className="ml-auto hidden shrink-0 lg:inline">Dados consultados em tempo real · cache temporário no servidor</span>
    </footer>
  );
}

export function Shell() {
  const app = useApp();
  const { country, view, query, dataset, reset, mobileTab, setMobileTab, compare } = app;
  const { geo, error: geoError } = useGeo();
  const [hover, setHover] = useState<CountryFeature | null>(null);
  const [mobileSearch, setMobileSearch] = useState(false);
  const desktop = useIsDesktop();
  const { panels, toggle: togglePanel } = usePanels();
  const featMap = useMemo(() => new Map((geo?.features ?? []).map((f) => [f.properties.iso3, f])), [geo]);

  // Esc returns to the global view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const typing = e.target instanceof HTMLElement && /input|textarea|select/i.test(e.target.tagName);
      if (typing) return;
      if (dataset) app.openDataset(null);
      else reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dataset, reset, app]);

  const left =
    view === "compare" ? (
      <ComparePanel />
    ) : country ? (
      <CountryPanel iso3={country} features={featMap} />
    ) : (
      <GlobalPanel countryCount={geo?.features.length ?? 0} sourceCount={SOURCE_COUNT} />
    );

  const right =
    view === "sources" ? (
      <SourcesPanel />
    ) : dataset ? (
      <DatasetPreview ds={dataset} />
    ) : view === "compare" ? (
      <div className="flex h-full items-center justify-center p-8 text-center text-[13px] text-muted">
        Escolha um indicador e uma fonte à esquerda para comparar.
      </div>
    ) : query ? (
      <ResultsPanel />
    ) : (
      <DiscoverPanel />
    );

  const globeBlock = (
    <section className="relative h-full min-h-0 overflow-hidden" aria-label="Globo">
      <div className="grid-bg pointer-events-none absolute inset-0" />
      {geo && <GlobeView features={geo.features} onHover={setHover} />}
      {geoError && <p className="absolute inset-0 flex items-center justify-center text-[13px] text-danger">{geoError}</p>}

      {/* readout: hovered / selected */}
      <div className="pointer-events-none absolute left-4 top-4 hidden space-y-1 md:block font-mono text-[10.5px] uppercase tracking-wider text-faint">
        <p>
          {hover ? (
            <span className="flex items-center gap-2 text-fg">
              <Flag iso2={hover.properties.iso2} className="h-2.5 w-4" /> {hover.properties.name_pt} · {hover.properties.iso3}
            </span>
          ) : (
            "Passe o cursor sobre um país"
          )}
        </p>
        <p>{hover ? `${hover.properties.ly.toFixed(2)}°, ${hover.properties.lx.toFixed(2)}° · ${hover.properties.continent}` : "Clique para selecionar"}</p>
      </div>

      <div className="absolute bottom-4 left-4 flex flex-col gap-2 font-mono text-[10.5px] uppercase tracking-wider text-faint">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-[var(--hl)]" /> Selecionado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 bg-[var(--hl-2)]" /> Comparação
          </span>
        </div>
      </div>
      {desktop && (
        <>
          <PanelToggle side="left" open={panels.left} onToggle={() => togglePanel("left")} />
          <PanelToggle side="right" open={panels.right} onToggle={() => togglePanel("right")} />
        </>
      )}
      <div className="absolute bottom-4 right-4 flex gap-2">
        {(country || compare.length > 0) && (
          <button
            onClick={reset}
            className="flex h-8 items-center gap-1.5 border border-line-strong bg-panel/80 px-2.5 text-[12px] text-muted backdrop-blur hover:text-fg"
          >
            <RotateCcw size={13} /> Visão global
          </button>
        )}
      </div>
    </section>
  );

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-elev px-4">
        <button onClick={reset} className="flex shrink-0 items-center gap-2.5" aria-label="World Data Hub — visão global">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden className="text-fg">
            <circle cx="11" cy="11" r="9.5" fill="none" stroke="currentColor" strokeWidth="1" />
            <ellipse cx="11" cy="11" rx="4" ry="9.5" fill="none" stroke="currentColor" strokeWidth="1" opacity=".6" />
            <line x1="1.5" y1="11" x2="20.5" y2="11" stroke="currentColor" strokeWidth="1" opacity=".6" />
            <circle cx="15.5" cy="7" r="1.8" fill="var(--accent)" />
          </svg>
          <span className="hidden font-mono text-[12px] uppercase tracking-[0.18em] text-fg sm:inline">
            World Data <span className="text-faint">Hub</span>
          </span>
        </button>
        <div className="hidden max-w-[620px] flex-1 md:block">
          <SearchBox />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => setMobileSearch(true)}
            className="flex h-9 w-9 items-center justify-center border border-line-strong text-muted md:hidden"
            aria-label="Pesquisar"
          >
            <Search size={15} />
          </button>
          <NavTabs />
          <AccentToggle />
          <ThemeToggle />
        </div>
      </header>

      {mobileSearch && (
        <div className="fixed inset-0 z-50 bg-bg/95 p-4 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <SearchBox autoFocus onDone={() => setMobileSearch(false)} />
            <button
              onClick={() => setMobileSearch(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center text-muted"
              aria-label="Fechar pesquisa"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Desktop / large tablet: three columns. Only one layout is mounted so there is a single WebGL context. */}
      {desktop === true && (
        <main className="workspace min-h-0 flex-1" data-left={panels.left ? "open" : "closed"} data-right={panels.right ? "open" : "closed"}>
          <aside id="panel-left" className="side-panel" data-side="left" data-state={panels.left ? "open" : "closed"} inert={!panels.left}>
            <div className="side-panel-inner overflow-hidden border-r border-line bg-panel">{left}</div>
          </aside>
          {globeBlock}
          <aside id="panel-right" className="side-panel" data-side="right" data-state={panels.right ? "open" : "closed"} inert={!panels.right}>
            <div className="side-panel-inner overflow-hidden border-l border-line bg-panel">{right}</div>
          </aside>
        </main>
      )}

      {/* Mobile & small tablet: globe on top, panels in tabs */}
      {desktop === false && (
        <main className="flex min-h-0 flex-1 flex-col">
          <div className={cx("border-b border-line", mobileTab === "globe" ? "min-h-0 flex-1" : "h-[30vh] shrink-0 md:h-[36vh]")}>{globeBlock}</div>
          <div className="flex shrink-0 border-b border-line bg-elev" role="tablist">
            {(
              [
                ["globe", "Globo"],
                ["country", view === "compare" ? "Comparar" : country ? "País" : "Início"],
                ["data", dataset ? "Dados" : query ? "Resultados" : view === "sources" ? "Fontes" : "Temas"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={mobileTab === id}
                onClick={() => setMobileTab(id)}
                className={cx(
                  "flex-1 py-2.5 font-mono text-[11px] uppercase tracking-wider",
                  mobileTab === id ? "border-b-2 border-accent text-fg" : "text-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {mobileTab !== "globe" && (
            <div className="min-h-0 flex-1 overflow-hidden bg-panel">{mobileTab === "data" ? right : left}</div>
          )}
        </main>
      )}
      {desktop === null && <div className="flex-1" />}

      <StatusTicker />
    </div>
  );
}
