"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import * as THREE from "three";
import { useApp } from "@/lib/client/store";
import {
  R,
  buildBorders,
  buildDots,
  buildGraticule,
  buildHitIndex,
  buildLabels,
  disposeObject,
  landTexture,
  parseColor,
  rasterizeLand,
  toLatLng,
  type LabelLayer,
} from "./surface";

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
  /** Low-res outlines (110m). The dotted land is now derived from `features`; kept for API compatibility. */
  dots?: CountryFeature[];
  onHover?: (f: CountryFeature | null) => void;
}

const HOME = { lat: 12, lng: -28, altitude: 2.35 };
/** Keep rendering this long after the last interaction / state change before idling the loop. */
const IDLE_MS = 2200;

function readVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function withAlpha(color: string, alpha: number) {
  const c = new THREE.Color(color);
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${alpha})`;
}

function usePalette() {
  const [key, setKey] = useState<string>("dark");
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setKey(el.dataset.theme ?? "dark");
    update();
    const mo = new MutationObserver(update);
    mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return useMemo(() => {
    if (typeof window === "undefined") return null;
    const theme = key;
    return {
      theme,
      globe: readVar("--globe") || "#121316",
      dot: readVar("--globe-dot") || "rgba(236,234,229,.78)",
      hover: readVar("--globe-hover") || "rgba(236,234,229,.16)",
      hl: readVar("--hl") || "#4d9bff",
      hl2: readVar("--hl-2") || readVar("--fg-muted") || "#9a9b9e",
      fg: readVar("--fg") || "#eceae5",
      line: readVar("--line-strong") || "#34373c",
    };
  }, [key]);
}

function monoFamily() {
  const probe = document.createElement("span");
  probe.style.fontFamily = "var(--font-mono)";
  document.body.appendChild(probe);
  const fam = getComputedStyle(probe).fontFamily || "ui-monospace, monospace";
  probe.remove();
  return fam;
}

/**
 * Render-loop controller. The library renders every animation frame; when the globe is
 * not auto-rotating, not animating arcs / camera tweens and nobody is interacting, there is
 * nothing new to draw, so the loop is paused and resumed on the next event. Also pauses
 * while the globe is off-screen or the tab is hidden.
 */
function createLoop() {
  let g: GlobeMethods | null = null;
  let running = true;
  let until = 0;
  let visible = true;
  let pressed = false;
  let arcs = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const pause = () => {
    if (running && g) g.pauseAnimation();
    running = false;
  };
  const check = () => {
    clearTimeout(timer);
    if (!g) return;
    if (!visible) return pause();
    const wait = until - performance.now();
    const busy = g.controls().autoRotate || arcs || pressed;
    if (wait > 0 || busy) {
      timer = setTimeout(check, Math.max(wait, 400));
      return;
    }
    pause();
  };
  const wake = (ms = IDLE_MS) => {
    until = Math.max(until, performance.now() + ms);
    if (!g || !visible) return;
    if (!running) {
      g.resumeAnimation();
      running = true;
    }
    clearTimeout(timer);
    timer = setTimeout(check, 400);
  };
  return {
    wake,
    attach: (globe: GlobeMethods) => {
      g = globe;
      wake();
    },
    extend: (ms: number) => {
      until = Math.max(until, performance.now() + ms);
    },
    setVisible: (v: boolean) => {
      visible = v;
      if (v) wake();
      else check();
    },
    setPressed: (p: boolean) => {
      pressed = p;
      wake();
    },
    setArcs: (a: boolean) => {
      arcs = a;
      wake();
    },
    dispose: () => clearTimeout(timer),
  };
}

const tooltipHtml = (p: CountryFeature["properties"]) =>
  `<div style="font-family:var(--font-geist-mono),monospace;font-size:11px;letter-spacing:.06em;background:var(--panel);color:var(--fg);border:1px solid var(--line-strong);padding:6px 8px;text-transform:uppercase">${p.name_pt}<span style="opacity:.55;margin-left:8px">${p.iso3}</span></div>`;

export default function GlobeView({ features, onHover }: Props) {
  const { country, compare, selectCountry, toggleCompare, resetNonce, view } = useApp();
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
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

  /* ---------------------------------------------------------------------------------- */
  /* Static geography: rasterised once per dataset                                       */
  /* ---------------------------------------------------------------------------------- */

  const land = useMemo(() => (typeof document === "undefined" ? null : rasterizeLand(features)), [features]);
  const hitTest = useMemo(() => buildHitIndex(features), [features]);
  const byIso = useMemo(() => new Map(features.map((f) => [f.properties.iso3, f])), [features]);

  const material = useMemo(() => {
    if (!palette) return undefined;
    return new THREE.MeshPhongMaterial({ color: new THREE.Color(palette.globe), shininess: 6, specular: new THREE.Color("#222222") });
  }, [palette]);
  useEffect(() => () => material?.dispose(), [material]);

  // Land texture needs the renderer (anisotropy), so it is attached once the globe is ready
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready || !material || !land) return;
    // ocean keeps the original globe tone; land is a slightly lifted grey of the same palette
    const ocean = new THREE.Color(palette!.globe);
    const ground = ocean.clone().lerp(new THREE.Color(palette!.fg), palette!.theme === "light" ? 0.07 : 0.055);
    const tex = landTexture(land, `#${ocean.getHexString()}`, `#${ground.getHexString()}`, g.renderer() as THREE.WebGLRenderer);
    // mutate the material through the scene (the one passed as globeMaterial)
    let mat: THREE.MeshPhongMaterial | null = null;
    g.scene().traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m === material) mat = m as THREE.MeshPhongMaterial;
    });
    if (!mat) return;
    const target: THREE.MeshPhongMaterial = mat;
    target.map = tex;
    target.color.set(0xffffff);
    target.needsUpdate = true;
    return () => {
      target.map = null;
      tex.dispose();
    };
  }, [ready, material, land, palette]);

  /* ---------------------------------------------------------------------------------- */
  /* Render-loop management: pause when idle, off-screen or hidden                      */
  /* ---------------------------------------------------------------------------------- */

  const [loop] = useState(createLoop);
  const wake = loop.wake;
  useEffect(() => () => loop.dispose(), [loop]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !ready || !globeRef.current) return;
    loop.attach(globeRef.current);
    let onScreen = true;
    const update = () => loop.setVisible(onScreen && document.visibilityState === "visible");
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ready, loop]);

  /* ---------------------------------------------------------------------------------- */
  /* Custom layers: dotted land, borders, graticule, names                              */
  /* ---------------------------------------------------------------------------------- */

  const layers = useRef<{
    dots?: THREE.Points;
    borders?: THREE.LineSegments;
    grid?: THREE.LineSegments;
    labels?: LabelLayer;
  }>({});
  const [labelsBuilt, setLabelsBuilt] = useState(0);

  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready || !land) return;
    const scene = g.scene();
    const renderer = g.renderer() as THREE.WebGLRenderer;
    const L = layers.current;
    const noRaycast = () => {};

    L.dots = buildDots(land.isLand);
    L.borders = buildBorders(features);
    L.grid = buildGraticule();
    const objs: THREE.Object3D[] = [L.dots, L.borders, L.grid];

    // Per-frame uniforms (viewport size / DPR may change, e.g. adaptive resolution)
    const sz = new THREE.Vector2();
    let last = 0;
    const samples: number[] = [];
    L.dots.onBeforeRender = (r) => {
      r.getSize(sz);
      const dpr = r.getPixelRatio();
      (L.dots!.material as THREE.ShaderMaterial).uniforms.uBufferH.value = sz.y * dpr;
      if (L.labels) (L.labels.mesh.material as THREE.ShaderMaterial).uniforms.uViewH.value = sz.y;

      // Adaptive resolution: if frames are consistently slow, step the pixel ratio down.
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (dt > 0 && dt < 250) samples.push(dt);
      if (samples.length >= 120) {
        samples.sort((a, b) => a - b);
        const median = samples[samples.length >> 1];
        samples.length = 0;
        if (median > 24 && dpr > 1) r.setPixelRatio(Math.max(1, dpr - 0.5));
      }
    };

    for (const o of objs) {
      o.raycast = noRaycast;
      scene.add(o);
    }

    let cancelled = false;
    const fam = monoFamily();
    const fontsReady = document.fonts?.load ? document.fonts.load(`500 34px ${fam}`).catch(() => undefined) : Promise.resolve();
    fontsReady.then(() => {
      if (cancelled) return;
      L.labels = buildLabels(features, fam, renderer);
      L.labels.mesh.raycast = noRaycast;
      scene.add(L.labels.mesh);
      setLabelsBuilt((n) => n + 1);
    });

    return () => {
      cancelled = true;
      const all = [...objs, ...(L.labels ? [L.labels.mesh] : [])];
      for (const o of all) {
        scene.remove(o);
        disposeObject(o);
      }
      layers.current = {};
    };
  }, [ready, land, features]);

  // Theme / colours: only uniforms change, geometry is untouched
  useEffect(() => {
    const L = layers.current;
    if (!palette || !L.dots) return;
    const fg = parseColor(palette.fg);
    const dot = parseColor(palette.dot);
    const light = palette.theme === "light";
    const dm = L.dots.material as THREE.ShaderMaterial;
    dm.uniforms.uColor.value.copy(dot.color);
    dm.uniforms.uOpacity.value = dot.alpha * (light ? 0.75 : 0.7);
    const bm = L.borders!.material as THREE.LineBasicMaterial;
    bm.color.copy(fg.color);
    bm.opacity = light ? 0.55 : 0.6;
    const gm = L.grid!.material as THREE.LineBasicMaterial;
    gm.color.copy(fg.color);
    gm.opacity = light ? 0.12 : 0.1;
    if (L.labels) {
      const lm = L.labels.mesh.material as THREE.ShaderMaterial;
      lm.uniforms.uColor.value.copy(fg.color);
      lm.uniforms.uOpacity.value = light ? 0.8 : 0.78;
    }
    wake();
  }, [palette, ready, labelsBuilt, wake]);

  // Hide on-surface names of selected / compared countries (they get the floating label)
  useEffect(() => {
    const L = layers.current;
    if (!L.labels) return;
    const hide = (L.labels.mesh.material as THREE.ShaderMaterial).uniforms.uHide.value as number[];
    hide.fill(-1);
    [country, ...compare].slice(0, 8).forEach((iso, i) => {
      if (iso) hide[i] = L.labels!.ids.get(iso) ?? -1;
    });
    wake();
  }, [country, compare, labelsBuilt, wake]);

  /* ---------------------------------------------------------------------------------- */
  /* Camera                                                                              */
  /* ---------------------------------------------------------------------------------- */

  // Camera: fly to selected country / back home
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready) return;
    const f = country ? byIso.get(country) : null;
    const controls = g.controls();
    if (f) {
      controls.autoRotate = false;
      wake(1100 + IDLE_MS);
      g.pointOfView({ lat: f.properties.ly, lng: f.properties.lx, altitude: 1.65 }, 1100);
    }
  }, [country, byIso, ready, wake]);

  const lastReset = useRef(resetNonce);
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready || lastReset.current === resetNonce) return;
    lastReset.current = resetNonce;
    wake(1100 + IDLE_MS);
    g.pointOfView(HOME, 1100);
    g.controls().autoRotate = true;
  }, [resetNonce, ready, wake]);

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
    // damping keeps emitting "change" after release: keep the loop alive until it settles
    controls.addEventListener("change", () => loop.extend(300));
    g.pointOfView(HOME, 0);
    // softer, directional light so the sphere reads as an object
    const lights = g.lights();
    lights.forEach((l) => {
      if ((l as THREE.AmbientLight).isAmbientLight) l.intensity = 2.4;
      if ((l as THREE.DirectionalLight).isDirectionalLight) l.intensity = 0.9;
    });
    setReady(true);
  }, [country, loop]);

  /* ---------------------------------------------------------------------------------- */
  /* Pointer: analytic hover / click (no per-frame raycasting of country meshes)        */
  /* ---------------------------------------------------------------------------------- */

  const hoveredRef = useRef<CountryFeature | null>(null);
  const handlers = useRef({ onHover, selectCountry, toggleCompare, view, country });
  useEffect(() => {
    handlers.current = { onHover, selectCountry, toggleCompare, view, country };
  }, [onHover, selectCountry, toggleCompare, view, country]);

  useEffect(() => {
    const el = wrapRef.current;
    const g = globeRef.current;
    if (!el || !g || !ready) return;
    const camera = g.camera();
    const canvas = (g.renderer() as THREE.WebGLRenderer).domElement;
    const ray = new THREE.Raycaster();
    const sphere = new THREE.Sphere(new THREE.Vector3(), R);
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();

    const pick = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectSphere(sphere, hit)) return null;
      const { lat, lng } = toLatLng(hit);
      return hitTest(lat, lng);
    };

    const setHover = (f: CountryFeature | null, x: number, y: number) => {
      const tip = tipRef.current;
      if (tip) {
        if (f) {
          const rect = el.getBoundingClientRect();
          tip.style.transform = `translate(${x - rect.left + 14}px, ${y - rect.top + 14}px)`;
        }
        tip.style.visibility = f ? "visible" : "hidden";
      }
      if (f === hoveredRef.current) return;
      hoveredRef.current = f;
      if (tip && f) tip.innerHTML = tooltipHtml(f.properties);
      canvas.classList.toggle("clickable", !!f);
      setHovered(f);
      handlers.current.onHover?.(f);
    };

    const drag = { x: 0, y: 0, moved: false, pressed: false, id: -1 };

    // rAF-coalesced pointer move: at most one hit-test per frame
    let pending: PointerEvent | null = null;
    let raf = 0;
    const flush = () => {
      raf = 0;
      const ev = pending;
      pending = null;
      if (!ev) return;
      // like before: no hover while dragging the globe
      if (drag.pressed && drag.moved) return;
      setHover(pick(ev.clientX, ev.clientY), ev.clientX, ev.clientY);
    };

    const onDown = (ev: PointerEvent) => {
      wake();
      drag.pressed = true;
      loop.setPressed(true);
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      drag.moved = false;
      drag.id = ev.pointerId;
      if (ev.pointerType !== "mouse") setHover(pick(ev.clientX, ev.clientY), ev.clientX, ev.clientY);
    };
    const onMove = (ev: PointerEvent) => {
      wake();
      if (drag.pressed && ev.pointerId === drag.id) {
        const tol = ev.pointerType === "mouse" ? 3 : 8;
        if (Math.abs(ev.clientX - drag.x) > tol || Math.abs(ev.clientY - drag.y) > tol) drag.moved = true;
      }
      pending = ev;
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const onUp = (ev: PointerEvent) => {
      if (!drag.pressed || ev.pointerId !== drag.id) return;
      drag.pressed = false;
      loop.setPressed(false);
      wake();
      if (drag.moved || ev.button !== 0) return;
      const f = pick(ev.clientX, ev.clientY);
      if (!f) return;
      const h = handlers.current;
      if (ev.shiftKey || ev.metaKey || ev.ctrlKey || (h.view === "compare" && h.country && f.properties.iso3 !== h.country)) {
        h.toggleCompare(f.properties.iso3);
      } else h.selectCountry(f.properties.iso3);
    };
    const onLeave = () => {
      pending = null;
      setHover(null, 0, 0);
    };
    const onWheel = () => wake();

    el.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    el.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onUp, { passive: true });
    el.addEventListener("pointerleave", onLeave, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown, { capture: true });
      el.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("wheel", onWheel);
    };
  }, [ready, hitTest, wake, loop]);

  /* ---------------------------------------------------------------------------------- */
  /* Highlight layer: only the active countries are real polygon meshes                 */
  /* ---------------------------------------------------------------------------------- */

  const active = useMemo(() => {
    const list: CountryFeature[] = [];
    const add = (f?: CountryFeature | null) => f && !list.includes(f) && list.push(f);
    add(country ? byIso.get(country) : null);
    compare.forEach((c) => add(byIso.get(c)));
    add(hovered);
    return list;
  }, [country, compare, hovered, byIso]);

  useEffect(() => {
    wake();
  }, [active, size, wake]);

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
  useEffect(() => {
    loop.setArcs(arcs.length > 0);
  }, [arcs, loop]);

  const isSelected = useCallback((f: CountryFeature) => f.properties.iso3 === country, [country]);
  const isCompared = useCallback((f: CountryFeature) => compare.includes(f.properties.iso3), [compare]);

  const capColor = useCallback(
    (d: object) => {
      const f = d as CountryFeature;
      if (!palette) return "rgba(0,0,0,0)";
      if (isSelected(f)) return withAlpha(palette.hl, 0.34);
      if (isCompared(f)) return withAlpha(palette.hl2, 0.3);
      return palette.hover;
    },
    [palette, isSelected, isCompared],
  );
  const sideColor = useCallback(
    (d: object) => {
      const f = d as CountryFeature;
      if (!palette) return "rgba(0,0,0,0)";
      if (isSelected(f)) return withAlpha(palette.hl, 0.22);
      if (isCompared(f)) return withAlpha(palette.hl2, 0.18);
      return "rgba(0,0,0,0)";
    },
    [palette, isSelected, isCompared],
  );
  const strokeColor = useCallback(
    (d: object) => {
      const f = d as CountryFeature;
      if (!palette) return "rgba(0,0,0,0)";
      if (isSelected(f)) return palette.hl;
      if (isCompared(f)) return palette.hl2;
      return palette.fg;
    },
    [palette, isSelected, isCompared],
  );
  const altitude = useCallback(
    (d: object) => {
      const f = d as CountryFeature;
      if (isSelected(f)) return 0.022;
      if (isCompared(f)) return 0.016;
      return 0.012;
    },
    [isSelected, isCompared],
  );
  const htmlElement = useCallback(
    (d: object) => {
      const l = d as (typeof labels)[number];
      const el = document.createElement("div");
      el.className = "globe-label";
      el.style.color = l.kind === "sel" ? palette!.hl : palette!.hl2;
      el.textContent = l.text;
      return el;
    },
    [palette],
  );
  const arcColor = useCallback(() => [palette!.hl, palette!.hl2], [palette]);
  const geometryOf = useCallback((d: object) => (d as CountryFeature).geometry as never, []);
  const rendererConfig = useMemo(() => ({ antialias: true, alpha: true, powerPreference: "high-performance" as const }), []);

  if (!palette) return <div ref={wrapRef} className="h-full w-full" />;

  return (
    <div ref={wrapRef} className="relative h-full w-full" data-testid="globe" aria-label="Globo interativo dos países">
      {size.w > 0 && (
        <Globe
          ref={globeRef}
          width={size.w}
          height={size.h}
          rendererConfig={rendererConfig}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={material}
          showAtmosphere
          atmosphereColor={palette.theme === "dark" ? "#9aa3ad" : "#9a9890"}
          atmosphereAltitude={0.12}
          onGlobeReady={onReady}
          // Hover / click are resolved analytically (see pointer effect); the library's
          // per-frame raycast over every scene object is switched off.
          enablePointerInteraction={false}
          // Highlight layer: only selected / compared / hovered countries become meshes
          polygonsData={active}
          polygonGeoJsonGeometry={geometryOf}
          polygonCapColor={capColor}
          polygonSideColor={sideColor}
          polygonStrokeColor={strokeColor}
          polygonAltitude={altitude}
          polygonsTransitionDuration={280}
          // Labels for selected / compared
          htmlElementsData={labels}
          htmlAltitude={0.03}
          htmlElement={htmlElement}
          htmlTransitionDuration={0}
          // Comparison arcs
          arcsData={arcs}
          arcColor={arcColor}
          arcStroke={0.5}
          arcAltitudeAutoScale={0.45}
          arcDashLength={0.35}
          arcDashGap={0.15}
          arcDashAnimateTime={2600}
          arcsTransitionDuration={600}
        />
      )}
      <div
        ref={tipRef}
        className="pointer-events-none absolute left-0 top-0 z-10"
        style={{ visibility: "hidden", willChange: "transform" }}
        role="tooltip"
      />
    </div>
  );
}
