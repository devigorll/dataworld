"use client";

import { Search, CornerDownLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CONCEPTS } from "@/data/catalog";
import { useApp } from "@/lib/client/store";
import { allCountries, normalize } from "@/lib/shared/countries";
import { parseQuery } from "@/lib/shared/query";
import { cx, Flag } from "./ui";

type Suggestion =
  | { kind: "country"; iso3: string; iso2: string; label: string }
  | { kind: "concept"; key: string; label: string; category: string }
  | { kind: "query"; label: string };

export function SearchBox({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const { search, selectCountry, query, country } = useApp();
  const [value, setValue] = useState(query);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the input in sync when the query changes elsewhere
  useEffect(() => setValue(query), [query]);

  // "/" or Ctrl/Cmd+K focuses the search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /input|textarea|select/i.test(e.target.tagName);
      if ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const parsed = useMemo(() => (value.trim() ? parseQuery(value) : null), [value]);

  const suggestions = useMemo<Suggestion[]>(() => {
    const n = normalize(value);
    if (!n) return [];
    const out: Suggestion[] = [{ kind: "query", label: value.trim() }];
    const lastWord = n.split(" ").slice(-2).join(" ");
    for (const c of allCountries()) {
      if (out.length > 5) break;
      if (normalize(c.name).startsWith(lastWord) || normalize(c.nameEn).startsWith(lastWord))
        out.push({ kind: "country", iso3: c.iso3, iso2: c.iso2, label: c.name });
    }
    const conceptHits = CONCEPTS.filter((c) => normalize(c.name).includes(n) || c.keywords.some((k) => normalize(k).startsWith(n))).slice(0, 5);
    for (const c of conceptHits) out.push({ kind: "concept", key: c.key, label: c.name, category: c.category });
    return out.slice(0, 10);
  }, [value]);

  const run = (s?: Suggestion) => {
    const pick = s ?? suggestions[active] ?? { kind: "query", label: value };
    if (pick.kind === "country") {
      selectCountry(pick.iso3);
      setValue("");
    } else if (pick.kind === "concept") {
      const c = CONCEPTS.find((x) => x.key === pick.key)!;
      const q = country ? `${c.name.replace(/\(.*?\)/g, "").trim()}` : c.name.replace(/\(.*?\)/g, "").trim();
      search(q, country ? { countries: [country] } : {});
      setValue(q);
    } else if (pick.label.trim()) {
      search(pick.label.trim(), {});
    }
    setOpen(false);
    inputRef.current?.blur();
    onDone?.();
  };

  return (
    <div className="relative w-full">
      <div
        className={cx("flex h-9 items-center gap-2 border bg-panel px-3 transition-colors", open ? "border-fg/50" : "border-line-strong hover:border-fg/30")}
      >
        <Search size={15} className="shrink-0 text-muted" aria-hidden />
        <input
          ref={inputRef}
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, suggestions.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              run();
            } else if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
          placeholder="Pesquisar indicador, país ou tema — ex.: PIB da Alemanha 2000-2020"
          aria-label="Pesquisar dados"
          role="combobox"
          aria-expanded={open && suggestions.length > 0}
          aria-controls="search-suggestions"
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-fg placeholder:text-faint focus:outline-none"
        />
        <kbd className="hidden shrink-0 border border-line-strong px-1.5 font-mono text-[10px] text-faint md:inline">/</kbd>
      </div>

      {open && suggestions.length > 0 && (
        <div
          id="search-suggestions"
          role="listbox"
          className="animate-in absolute left-0 right-0 top-10 z-50 border border-line-strong bg-panel shadow-[var(--shadow)]"
        >
          {parsed && (parsed.countries.length > 0 || parsed.concepts.length > 0 || parsed.from) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2 font-mono text-[10.5px] uppercase tracking-wider text-faint">
              <span>Interpretação:</span>
              {parsed.concepts[0] && <span className="text-fg">{CONCEPTS.find((c) => c.key === parsed.concepts[0])?.name}</span>}
              {parsed.countries.map((c) => (
                <span key={c} className="text-accent">
                  {allCountries().find((x) => x.iso3 === c)?.name}
                </span>
              ))}
              {parsed.category && <span>{CATEGORIES.find((c) => c.id === parsed.category)?.name}</span>}
              {(parsed.from || parsed.to) && (
                <span>
                  {parsed.from ?? "…"}–{parsed.to ?? "…"}
                </span>
              )}
            </div>
          )}
          {suggestions.map((s, i) => (
            <button
              key={i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(s)}
              onMouseEnter={() => setActive(i)}
              className={cx("flex w-full items-center gap-3 px-3 py-2 text-left text-[13px]", i === active ? "bg-panel-2 text-fg" : "text-muted")}
            >
              {s.kind === "country" && <Flag iso2={s.iso2} className="h-3 w-[18px]" />}
              {s.kind === "concept" && <span className="h-2 w-2 rounded-full" style={{ background: CATEGORIES.find((c) => c.id === s.category)?.color }} />}
              {s.kind === "query" && <Search size={13} className="text-faint" />}
              <span className="flex-1 truncate">
                {s.kind === "query" ? (
                  <>
                    Pesquisar “<span className="text-fg">{s.label}</span>” em todas as fontes
                  </>
                ) : (
                  s.label
                )}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                {s.kind === "country" ? "País" : s.kind === "concept" ? "Indicador" : ""}
              </span>
              {i === active && <CornerDownLeft size={12} className="text-faint" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
