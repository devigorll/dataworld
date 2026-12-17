/**
 * Static geographic layers for the main globe, built once and drawn with a handful of
 * GPU-friendly objects instead of hundreds of per-country meshes:
 *
 *  - land/ocean texture (equirectangular raster of the 1:50m Natural Earth polygons)
 *  - dotted land: a single THREE.Points cloud (1 draw call, sized/faded in the shader)
 *  - country borders + coastlines: a single merged THREE.LineSegments (1 draw call)
 *  - graticule (lat/lng grid): a single THREE.LineSegments (1 draw call)
 *  - country names: one merged mesh of curved quads sampling a single-channel text atlas
 *    (1 draw call). Level of detail (which names show at which zoom) is decided per vertex
 *    on the GPU from the camera distance, so nothing is recomputed on the CPU per frame.
 *
 * Hit-testing (hover / click) is done analytically (ray ∩ sphere → lat/lng → point in polygon)
 * so the render loop never raycasts the country geometry.
 */
import * as THREE from "three";
import type { CountryFeature } from "./GlobeView";

export const R = 100; // three-globe radius

const D2R = Math.PI / 180;

/** Same projection as three-globe's polar2Cartesian (lat/lng in degrees). */
export function toXYZ(lat: number, lng: number, r = R, out = new THREE.Vector3()) {
  const phi = (90 - lat) * D2R;
  const theta = (90 - lng) * D2R;
  const s = Math.sin(phi);
  return out.set(r * s * Math.cos(theta), r * Math.cos(phi), r * s * Math.sin(theta));
}

/** Inverse of toXYZ (three-globe's cartesian2Polar). */
export function toLatLng(p: THREE.Vector3) {
  const r = p.length();
  const phi = Math.acos(p.y / r);
  const theta = Math.atan2(p.z, p.x);
  return { lat: 90 - phi / D2R, lng: 90 - theta / D2R - (theta < -Math.PI / 2 ? 360 : 0) };
}

type Ring = number[][];
type Poly = Ring[];

function polygonsOf(f: CountryFeature): Poly[] {
  const g = f.geometry;
  return g.type === "Polygon" ? [g.coordinates as Poly] : (g.coordinates as Poly[]);
}

/** Parses "#rrggbb" / "rgb()" / "rgba()" into a THREE.Color plus alpha. */
export function parseColor(input: string): { color: THREE.Color; alpha: number } {
  const hex8 = input.match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i);
  if (hex8) return { color: new THREE.Color(`#${hex8[1]}`), alpha: parseInt(hex8[2], 16) / 255 };
  const m = input.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const [r, g, b, a] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { color: new THREE.Color(r / 255, g / 255, b / 255).convertSRGBToLinear(), alpha: Number.isFinite(a) ? a : 1 };
  }
  return { color: new THREE.Color(input), alpha: 1 };
}

/* ------------------------------------------------------------------------------------ */
/* Land raster: used both as the globe texture (gray land / deep ocean) and as dot mask  */
/* ------------------------------------------------------------------------------------ */

const LAND = 255;
const OCEAN = 168; // multiplier applied to the globe colour: ocean slightly deeper than land

export function rasterizeLand(features: CountryFeature[], width = 2048) {
  const height = width / 2;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = `rgb(${OCEAN},${OCEAN},${OCEAN})`;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = `rgb(${LAND},${LAND},${LAND})`;
  const sx = width / 360;
  const sy = height / 180;
  for (const f of features) {
    ctx.beginPath();
    for (const poly of polygonsOf(f)) {
      for (const ring of poly) {
        ring.forEach(([lng, lat], i) => {
          const x = (lng + 180) * sx;
          const y = (90 - lat) * sy;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      }
    }
    ctx.fill("evenodd");
  }
  const data = ctx.getImageData(0, 0, width, height).data;
  const isLand = (lat: number, lng: number) => {
    const x = Math.min(width - 1, Math.max(0, Math.floor((lng + 180) * sx)));
    const y = Math.min(height - 1, Math.max(0, Math.floor((90 - lat) * sy)));
    return data[(y * width + x) * 4] > (LAND + OCEAN) / 2;
  };
  return { canvas, data, isLand };
}

/** Colours the land mask with the theme's ocean / land greys (sRGB texture, 8 MB on the GPU). */
export function landTexture(
  land: { canvas: HTMLCanvasElement; data: Uint8ClampedArray },
  ocean: string,
  ground: string,
  renderer: THREE.WebGLRenderer,
) {
  const { width, height } = land.canvas;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  const srgb = (hex: string) => {
    const c = new THREE.Color(hex).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    return [c.r, c.g, c.b].map((v) => Math.round(v * 255));
  };
  const oc = srgb(ocean);
  const gc = srgb(ground);
  const src = land.data;
  const out = img.data;
  for (let i = 0; i < out.length; i += 4) {
    // antialiased coastline: blend by mask coverage
    const t = Math.min(1, Math.max(0, (src[i] - OCEAN) / (LAND - OCEAN)));
    out[i] = oc[0] + (gc[0] - oc[0]) * t;
    out[i + 1] = oc[1] + (gc[1] - oc[1]) * t;
    out[i + 2] = oc[2] + (gc[2] - oc[2]) * t;
    out[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------------------------ */
/* Dotted land                                                                           */
/* ------------------------------------------------------------------------------------ */

const DOT_VERT = /* glsl */ `
uniform float uSize;
uniform float uBufferH;
varying float vFade;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // world-space diameter → pixels (perspective-correct, independent of DPR)
  gl_PointSize = max(1.0, uSize * uBufferH * 0.5 * projectionMatrix[1][1] / -mv.z);
  vec3 n = normalize(position);
  vec3 v = normalize(cameraPosition - position);
  vFade = smoothstep(0.0, 0.35, dot(n, v));
}`;

const DOT_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.32, 0.5, d)) * uOpacity * vFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export function buildDots(isLand: (lat: number, lng: number) => boolean, stepDeg = 0.5) {
  const pos: number[] = [];
  const v = new THREE.Vector3();
  for (let lat = -89.75; lat <= 89.75; lat += stepDeg) {
    const n = Math.max(1, Math.round((360 * Math.cos(lat * D2R)) / stepDeg));
    // stagger every other ring for an even, organic distribution
    const offset = (Math.round((lat + 90) / stepDeg) % 2) * 0.5;
    for (let i = 0; i < n; i++) {
      const lng = -180 + ((i + offset) * 360) / n;
      if (!isLand(lat, lng)) continue;
      toXYZ(lat, lng, R * 1.0025, v);
      pos.push(v.x, v.y, v.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    vertexShader: DOT_VERT,
    fragmentShader: DOT_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSize: { value: stepDeg * D2R * R * 0.42 },
      uBufferH: { value: 800 },
      uColor: { value: new THREE.Color("#ffffff") },
      uOpacity: { value: 0.6 },
    },
  });
  const pts = new THREE.Points(geo, mat);
  pts.renderOrder = -3;
  return pts;
}

/* ------------------------------------------------------------------------------------ */
/* Borders / coastlines and graticule                                                    */
/* ------------------------------------------------------------------------------------ */

function lineMaterial() {
  return new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
}

export function buildBorders(features: CountryFeature[]) {
  const pos: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const f of features) {
    for (const poly of polygonsOf(f)) {
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++) {
          toXYZ(ring[i - 1][1], ring[i - 1][0], R * 1.003, a);
          toXYZ(ring[i][1], ring[i][0], R * 1.003, b);
          pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeBoundingSphere();
  const lines = new THREE.LineSegments(geo, lineMaterial());
  lines.renderOrder = -2;
  return lines;
}

export function buildGraticule(step = 15, res = 2) {
  const pos: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const r = R * 1.0015;
  for (let lat = -90 + step; lat < 90; lat += step) {
    for (let lng = -180; lng < 180; lng += res) {
      toXYZ(lat, lng, r, a);
      toXYZ(lat, lng + res, r, b);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  for (let lng = -180; lng < 180; lng += step) {
    for (let lat = -90 + step; lat < 90 - step; lat += res) {
      toXYZ(lat, lng, r, a);
      toXYZ(Math.min(lat + res, 90 - step), lng, r, b);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeBoundingSphere();
  const lines = new THREE.LineSegments(geo, lineMaterial());
  lines.renderOrder = -3;
  return lines;
}

/* ------------------------------------------------------------------------------------ */
/* Country names                                                                         */
/* ------------------------------------------------------------------------------------ */

const LABEL_VERT = /* glsl */ `
attribute vec3 aCenter;
attribute float aSize;
attribute float aId;
uniform float uViewH;
uniform float uMinPx;
uniform float uHide[8];
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // projected cap height in CSS pixels → fade in only when legible (LOD on the GPU)
  float dist = length(cameraPosition - aCenter);
  float px = aSize * uViewH * 0.5 * projectionMatrix[1][1] / dist;
  float a = smoothstep(uMinPx, uMinPx + 3.0, px);
  // fade names towards the limb, where they would be foreshortened
  a *= smoothstep(0.25, 0.55, dot(normalize(aCenter), normalize(cameraPosition - aCenter)));
  for (int i = 0; i < 8; i++) { if (abs(aId - uHide[i]) < 0.5) a = 0.0; }
  vAlpha = a;
}`;

const LABEL_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float a = texture2D(uMap, vUv).r * vAlpha * uOpacity;
  if (a < 0.02) discard;
  gl_FragColor = vec4(uColor, a);
}`;

interface Metrics {
  area: number; // approximate area in "equatorial square degrees"
  width: number; // width (deg·cosφ) of the largest polygon
}

function metrics(f: CountryFeature): Metrics {
  let area = 0;
  let best = { a: -1, w: 0 };
  for (const poly of polygonsOf(f)) {
    const ring = poly[0];
    let s = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let latSum = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      s += x1 * y2 - x2 * y1;
      minX = Math.min(minX, x1);
      maxX = Math.max(maxX, x1);
      latSum += y1;
    }
    const cos = Math.cos((latSum / ring.length) * D2R);
    const a = (Math.abs(s) / 2) * cos;
    area += a;
    if (a > best.a) best = { a, w: (maxX - minX) * cos };
  }
  return { area, width: best.w };
}

export interface LabelLayer {
  mesh: THREE.Mesh;
  ids: Map<string, number>;
}

/**
 * Builds one merged mesh with every country name, lying flat on (and curved along) the
 * sphere like the print on a physical globe. Text lives in a single-channel atlas (R8),
 * a quarter of the memory of an RGBA canvas texture.
 */
export function buildLabels(features: CountryFeature[], fontFamily: string, renderer: THREE.WebGLRenderer): LabelLayer {
  const FONT = 34;
  const ROW = Math.ceil(FONT * 1.3);
  const PAD = 10;
  const W = 2048;
  const font = `500 ${FONT}px ${fontFamily}`;

  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  (measure as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0.08em";

  const items = features
    .map((f) => {
      const text = f.properties.name_pt.toUpperCase();
      return { f, text, w: Math.ceil(measure.measureText(text).width) + PAD * 2, m: metrics(f) };
    })
    .sort((a, b) => b.m.area - a.m.area);

  // shelf packing
  let x = 0;
  let y = 0;
  const placed = items.map((it) => {
    if (x + it.w > W) {
      x = 0;
      y += ROW;
    }
    const p = { ...it, x, y };
    x += it.w;
    return p;
  });
  const H = THREE.MathUtils.ceilPowerOfTwo(y + ROW);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.font = font;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0.08em";
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  for (const p of placed) ctx.fillText(p.text, p.x + PAD, p.y + ROW / 2);
  const rgba = ctx.getImageData(0, 0, W, H).data;
  const red = new Uint8Array(W * H);
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4 + 3];

  const tex = new THREE.DataTexture(red, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.unpackAlignment = 1;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;

  const SEG = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const center: number[] = [];
  const size: number[] = [];
  const idAttr: number[] = [];
  const index: number[] = [];
  const ids = new Map<string, number>();
  const c = new THREE.Vector3();
  const e = new THREE.Vector3();
  const n = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const rr = R * 1.006;
  const unit = D2R * R; // world units per equatorial degree

  placed.forEach((p, id) => {
    const { lx, ly } = p.f.properties;
    ids.set(p.f.properties.iso3, id);
    const aspect = p.w / ROW;
    // cap height grows sub-linearly with area (small countries stay readable when zoomed),
    // and never gets wider than the country itself
    let h = 0.38 * Math.pow(Math.max(p.m.area, 0.01), 0.4);
    h = Math.min(h, (p.m.width * unit * 1.1) / aspect / unit);
    h = THREE.MathUtils.clamp(h, 0.17, 4.4) * unit;
    const w = h * aspect;

    toXYZ(ly, lx, rr, c);
    toXYZ(ly, lx + 0.01, rr, e).sub(c).normalize(); // east
    toXYZ(ly + 0.01, lx, rr, n).sub(c).normalize(); // north
    if (ly > 89.9) n.set(0, 0, 1);

    const base = pos.length / 3;
    for (let j = 0; j <= 1; j++) {
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG;
        tmp
          .copy(c)
          .addScaledVector(e, (u - 0.5) * w)
          .addScaledVector(n, (0.5 - j) * h)
          .setLength(rr);
        pos.push(tmp.x, tmp.y, tmp.z);
        uv.push((p.x + u * p.w) / W, (p.y + j * ROW) / H);
        center.push(c.x, c.y, c.z);
        size.push(h * 0.55);
        idAttr.push(id);
      }
    }
    for (let i = 0; i < SEG; i++) {
      const a = base + i;
      const b = base + i + 1;
      const d = base + SEG + 1 + i;
      const f = base + SEG + 2 + i;
      index.push(a, d, b, b, d, f);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("aCenter", new THREE.Float32BufferAttribute(center, 3));
  geo.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
  geo.setAttribute("aId", new THREE.Float32BufferAttribute(idAttr, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    vertexShader: LABEL_VERT,
    fragmentShader: LABEL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: tex },
      uColor: { value: new THREE.Color("#ffffff") },
      uOpacity: { value: 0.85 },
      uViewH: { value: 800 },
      uMinPx: { value: 6 },
      uHide: { value: new Array(8).fill(-1) },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1;
  return { mesh, ids };
}

/* ------------------------------------------------------------------------------------ */
/* Analytic hit-testing                                                                  */
/* ------------------------------------------------------------------------------------ */

interface IndexedPoly {
  f: CountryFeature;
  rings: Ring[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function buildHitIndex(features: CountryFeature[]) {
  const polys: IndexedPoly[] = [];
  for (const f of features) {
    for (const rings of polygonsOf(f)) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const [x, y] of rings[0]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      polys.push({ f, rings, minX, maxX, minY, maxY });
    }
  }
  return (lat: number, lng: number): CountryFeature | null => {
    for (const p of polys) {
      if (lng < p.minX || lng > p.maxX || lat < p.minY || lat > p.maxY) continue;
      let inside = false;
      for (const ring of p.rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
        }
      }
      if (inside) return p.f;
    }
    return null;
  };
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const u of Object.values((mat as THREE.ShaderMaterial).uniforms ?? {})) {
        if ((u.value as THREE.Texture)?.isTexture) (u.value as THREE.Texture).dispose();
      }
      mat.dispose();
    }
  });
}
