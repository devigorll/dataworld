"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import * as THREE from "three";
import { useApp } from "@/lib/client/store";

export interface CountryFeature {
  type: "Feature";
  properties: {
    iso3: string;
    iso2: string | null;
    name: string;
    name_pt: string;
    formal?: string | null;
    continent: string;
    lx: number;
    ly: number;
  };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
}

interface Props {
  features: CountryFeature[];
  dots: CountryFeature[];
  onHover?: (f: CountryFeature | null) => void;
}

const HOME = { lat: 12, lng: -28, altitude: 2.35 };

function readVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function withAlpha(color: string, alpha: number) {
  const c = new THREE.Color(color);
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
}

function usePalette() {
  const [theme, setTheme] = useState<string>("dark");
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setTheme(el.dataset.theme ?? "dark");
    update();
    const mo = new MutationObserver(update);
    mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return useMemo(() => {
    if (typeof window === "undefined") return null;
    void theme;
    return {
      theme,
      globe: readVar("--globe") || "#121316",
      dot: readVar("--globe-dot") || "rgba(236,234,229,.78)",
      hover: readVar("--globe-hover") || "rgba(236,234,229,.16)",
      accent: readVar("--accent") || "#d6f26a",
      accent2: readVar("--accent-2") || "#6fd3e6",
      fg: readVar("--fg") || "#eceae5",
      line: readVar("--line-strong") || "#34373c",
    };
  }, [theme]);
}

export default function GlobeView({ features, dots, onHover }: Props) {
  const { country, compare, selectCountry, toggleCompare, resetNonce, view } = useApp();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hovered, setHovered] = useState<CountryFeature | null>(null);
  const [ready, setReady] = useState(false);
  const palette = usePalette();

  // Responsive canvas size
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const material = useMemo(() => {
    if (!palette) return undefined;
    return new THREE.MeshPhongMaterial({ color: new THREE.Color(palette.globe), shininess: 6, specular: new THREE.Color("#222222") });
  }, [palette]);

  const byIso = useMemo(() => new Map(features.map((f) => [f.properties.iso3, f])), [features]);

  // Camera: fly to selected country / back home
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready) return;
    const f = country ? byIso.get(country) : null;
    const controls = g.controls();
    if (f) {
      controls.autoRotate = false;
      g.pointOfView({ lat: f.properties.ly, lng: f.properties.lx, altitude: 1.65 }, 1100);
    }
  }, [country, byIso, ready]);

  const lastReset = useRef(resetNonce);
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready || lastReset.current === resetNonce) return;
    lastReset.current = resetNonce;
    g.pointOfView(HOME, 1100);
    g.controls().autoRotate = true;
  }, [resetNonce, ready]);

  const onReady = useCallback(() => {
    const g = globeRef.current;
    if (!g) return;
    const controls = g.controls();
    controls.autoRotate = !country;
    controls.autoRotateSpeed = 0.35;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 130;
    controls.maxDistance = 520;
    controls.addEventListener("start", () => {
      controls.autoRotate = false;
    });
    g.pointOfView(HOME, 0);
    // softer, directional light so the sphere reads as an object
    const lights = g.lights();
    lights.forEach((l) => {
      if ((l as THREE.AmbientLight).isAmbientLight) l.intensity = 2.4;
      if ((l as THREE.DirectionalLight).isDirectionalLight) l.intensity = 0.9;
    });
    setReady(true);
  }, [country]);

  const isSelected = (f: CountryFeature) => f.properties.iso3 === country;
  const isCompared = (f: CountryFeature) => compare.includes(f.properties.iso3);

  const labels = useMemo(() => {
    const items: { lat: number; lng: number; text: string; kind: "sel" | "cmp" | "hover" }[] = [];
    const add = (f: CountryFeature | undefined, kind: "sel" | "cmp" | "hover") => {
      if (!f) return;
      items.push({ lat: f.properties.ly, lng: f.properties.lx, text: f.properties.name_pt, kind });
    };
    if (country) add(byIso.get(country), "sel");
    compare.forEach((c) => add(byIso.get(c), "cmp"));
    return items;
  }, [country, compare, byIso]);

  const arcs = useMemo(() => {
    const from = country ? byIso.get(country) : undefined;
    if (!from) return [];
    return compare
      .map((c) => byIso.get(c))
      .filter(Boolean)
      .map((to) => ({
        startLat: from.properties.ly,
        startLng: from.properties.lx,
        endLat: to!.properties.ly,
        endLng: to!.properties.lx,
      }));
  }, [country, compare, byIso]);

  if (!palette) return <div ref={wrapRef} className="h-full w-full" />;

  return (
    <div ref={wrapRef} className="relative h-full w-full" data-testid="globe" aria-label="Globo interativo dos países">
      {size.w > 0 && (
        <Globe
          ref={globeRef}
          width={size.w}
          height={size.h}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          showAtmosphere
          atmosphereColor={palette.theme === "dark" ? "#9aa3ad" : "#9a9890"}
          atmosphereAltitude={0.12}
          onGlobeReady={onReady}
          // Dotted land (visual layer, low-res geometry)
          hexPolygonsData={dots}
          hexPolygonResolution={3}
          hexPolygonMargin={0.42}
          hexPolygonUseDots
          hexPolygonDotResolution={6}
          hexPolygonAltitude={0.004}
          hexPolygonColor={() => palette.dot}
          // Interactive country shapes (selection layer)
          polygonsData={features}
          polygonGeoJsonGeometry={(d) => (d as CountryFeature).geometry as never}
          polygonCapColor={(d) => {
            const f = d as CountryFeature;
            if (isSelected(f)) return withAlpha(palette.accent, 0.42);
            if (isCompared(f)) return withAlpha(palette.accent2, 0.38);
            if (hovered === f) return palette.hover;
            return "rgba(0,0,0,0)";
          }}
          polygonSideColor={(d) => {
            const f = d as CountryFeature;
            if (isSelected(f)) return withAlpha(palette.accent, 0.25);
            if (isCompared(f)) return withAlpha(palette.accent2, 0.2);
            return "rgba(0,0,0,0)";
          }}
          polygonStrokeColor={(d) => {
            const f = d as CountryFeature;
            if (isSelected(f)) return palette.accent;
            if (isCompared(f)) return palette.accent2;
            if (hovered === f) return palette.fg;
            return withAlpha(palette.line, 0.0);
          }}
          polygonAltitude={(d) => {
            const f = d as CountryFeature;
            if (isSelected(f)) return 0.022;
            if (isCompared(f)) return 0.016;
            if (hovered === f) return 0.012;
            // Idle shapes sit just below the dotted land: their transparent caps still
            // write depth, so placing them above the dots would hide the land.
            return 0.001;
          }}
          polygonsTransitionDuration={280}
          polygonLabel={(d) => {
            const p = (d as CountryFeature).properties;
            return `<div style="font-family:var(--font-geist-mono),monospace;font-size:11px;letter-spacing:.06em;background:var(--panel);color:var(--fg);border:1px solid var(--line-strong);padding:6px 8px;text-transform:uppercase">${p.name_pt}<span style="opacity:.55;margin-left:8px">${p.iso3}</span></div>`;
          }}
          onPolygonHover={(d) => {
            const f = (d as CountryFeature) ?? null;
            setHovered(f);
            onHover?.(f);
          }}
          onPolygonClick={(d, ev) => {
            const f = d as CountryFeature;
            if (ev.shiftKey || ev.metaKey || ev.ctrlKey || (view === "compare" && country && f.properties.iso3 !== country)) {
              toggleCompare(f.properties.iso3);
            } else selectCountry(f.properties.iso3);
          }}
          showPointerCursor={(type) => type === "polygon"}
          // Labels for selected / compared
          htmlElementsData={labels}
          htmlAltitude={0.03}
          htmlElement={(d) => {
            const l = d as (typeof labels)[number];
            const el = document.createElement("div");
            el.className = "globe-label";
            el.style.color = l.kind === "sel" ? palette.accent : palette.accent2;
            el.textContent = l.text;
            return el;
          }}
          htmlTransitionDuration={0}
          // Comparison arcs
          arcsData={arcs}
          arcColor={() => [palette.accent, palette.accent2]}
          arcStroke={0.5}
          arcAltitudeAutoScale={0.45}
          arcDashLength={0.35}
          arcDashGap={0.15}
          arcDashAnimateTime={2600}
          arcsTransitionDuration={600}
        />
      )}
    </div>
  );
}
