"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { CategoryId, DatasetResult, SearchFilters, SeriesRef, SourceId } from "@/lib/shared/types";

export type View = "explore" | "compare" | "sources";

/** What the preview panel needs. Built from a search result or from a curated concept. */
export interface OpenDataset {
  ref: SeriesRef;
  title: string;
  result?: DatasetResult;
  concept?: string;
}

export interface AppState {
  country: string | null;
  compare: string[];
  view: View;
  query: string;
  filters: SearchFilters;
  dataset: OpenDataset | null;
  category: CategoryId | null;
  mobileTab: "globe" | "country" | "data";
}

interface Ctx extends AppState {
  selectCountry: (iso3: string | null) => void;
  toggleCompare: (iso3: string) => void;
  setCompare: (list: string[]) => void;
  setView: (v: View) => void;
  search: (q: string, filters?: SearchFilters) => void;
  setFilters: (f: SearchFilters) => void;
  openDataset: (d: OpenDataset | null) => void;
  setCategory: (c: CategoryId | null) => void;
  setMobileTab: (t: AppState["mobileTab"]) => void;
  reset: () => void;
  /** Bumped to ask the globe to fly back to the global view. */
  resetNonce: number;
}

const AppCtx = createContext<Ctx | null>(null);

const initial: AppState = {
  country: null,
  compare: [],
  view: "explore",
  query: "",
  filters: {},
  dataset: null,
  category: null,
  mobileTab: "globe",
};

function encodeDataset(d: OpenDataset | null) {
  if (!d) return undefined;
  return [d.ref.source, d.ref.code, d.ref.params ?? "", d.title, d.concept ?? ""].map(encodeURIComponent).join("~");
}

function decodeDataset(s: string | null): OpenDataset | null {
  if (!s) return null;
  const [source, code, params, title, concept] = s.split("~").map(decodeURIComponent);
  if (!source || !code) return null;
  return { ref: { source: source as SourceId, code, params: params || undefined }, title: title || code, concept: concept || undefined };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const [resetNonce, setResetNonce] = useState(0);
  const hydrated = useRef(false);

  // Restore from URL once (shareable links)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const country = sp.get("c")?.toUpperCase() ?? null;
    const compare = (sp.get("cmp") ?? "")
      .split(",")
      .filter((x) => /^[A-Z]{3}$/i.test(x))
      .map((x) => x.toUpperCase());
    const view = (sp.get("v") as View) || "explore";
    const query = sp.get("q") ?? "";
    const cat = (sp.get("cat") as CategoryId) || null;
    const dataset = decodeDataset(sp.get("ds"));
    const validCountry = country && /^[A-Z]{3}$/.test(country) ? country : null;
    // On small screens, open the tab that holds what the shared link points to.
    const mobileTab: AppState["mobileTab"] = dataset || query || view === "sources" ? "data" : validCountry ? "country" : "globe";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from the URL
    setState((s) => ({ ...s, country: validCountry, compare, view, query, dataset, category: cat, mobileTab }));
    hydrated.current = true;
  }, []);

  // Persist to URL
  useEffect(() => {
    if (!hydrated.current) return;
    const sp = new URLSearchParams();
    if (state.country) sp.set("c", state.country);
    if (state.compare.length) sp.set("cmp", state.compare.join(","));
    if (state.view !== "explore") sp.set("v", state.view);
    if (state.query) sp.set("q", state.query);
    if (state.category) sp.set("cat", state.category);
    const ds = encodeDataset(state.dataset);
    if (ds) sp.set("ds", ds);
    const url = `${window.location.pathname}${sp.toString() ? "?" + sp.toString() : ""}`;
    window.history.replaceState(null, "", url);
  }, [state.country, state.compare, state.view, state.query, state.dataset, state.category]);

  const selectCountry = useCallback((iso3: string | null) => {
    setState((s) => ({
      ...s,
      country: iso3,
      compare: s.compare.filter((c) => c !== iso3),
      category: iso3 === s.country ? s.category : null,
      mobileTab: iso3 ? "country" : s.mobileTab,
    }));
  }, []);

  const toggleCompare = useCallback((iso3: string) => {
    setState((s) => {
      if (iso3 === s.country) return s;
      const has = s.compare.includes(iso3);
      return { ...s, compare: has ? s.compare.filter((c) => c !== iso3) : [...s.compare, iso3].slice(-5) };
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      resetNonce,
      selectCountry,
      toggleCompare,
      setCompare: (list) => setState((s) => ({ ...s, compare: list.filter((c) => c !== s.country).slice(0, 5) })),
      setView: (view) => setState((s) => ({ ...s, view, dataset: view === "explore" ? s.dataset : null, mobileTab: "data" })),
      search: (query, filters) => setState((s) => ({ ...s, query, filters: filters ?? {}, view: "explore", dataset: null, mobileTab: "data" })),
      setFilters: (filters) => setState((s) => ({ ...s, filters })),
      openDataset: (dataset) => setState((s) => ({ ...s, dataset, mobileTab: dataset ? "data" : s.mobileTab })),
      setCategory: (category) => setState((s) => ({ ...s, category })),
      setMobileTab: (mobileTab) => setState((s) => ({ ...s, mobileTab })),
      reset: () => {
        setState((s) => ({ ...initial, view: s.view === "sources" ? "explore" : s.view }));
        setResetNonce((n) => n + 1);
      },
    }),
    [state, resetNonce, selectCountry, toggleCompare],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp fora do AppProvider");
  return ctx;
}

/* ---------------- favorites (localStorage) ---------------- */

const FAV_KEY = "wdh-favorites";

export function useFavorites() {
  const [favs, setFavs] = useState<OpenDataset[]>([]);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read persisted favorites after mount
      setFavs(JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"));
    } catch {
      /* ignore */
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === FAV_KEY) setFavs(JSON.parse(e.newValue ?? "[]"));
    };
    const onLocal = () => setFavs(JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"));
    window.addEventListener("storage", onStorage);
    window.addEventListener("wdh-favs", onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("wdh-favs", onLocal);
    };
  }, []);
  const key = (d: OpenDataset) => `${d.ref.source}:${d.ref.code}:${d.ref.params ?? ""}`;
  const isFav = (d: OpenDataset) => favs.some((f) => key(f) === key(d));
  const toggle = (d: OpenDataset) => {
    const next = isFav(d) ? favs.filter((f) => key(f) !== key(d)) : [{ ref: d.ref, title: d.title, concept: d.concept }, ...favs].slice(0, 30);
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
    setFavs(next);
    window.dispatchEvent(new Event("wdh-favs"));
  };
  return { favs, isFav, toggle };
}
