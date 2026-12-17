import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildHitIndex, parseColor, toLatLng, toXYZ } from "../src/components/globe/surface";
import type { CountryFeature } from "../src/components/globe/GlobeView";

const square = (iso3: string, x0: number, y0: number, x1: number, y1: number, hole?: number[][]): CountryFeature => ({
  type: "Feature",
  properties: { iso3, iso2: null, name: iso3, name_pt: iso3, continent: "", lx: (x0 + x1) / 2, ly: (y0 + y1) / 2 },
  geometry: {
    type: "Polygon",
    coordinates: [
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
      ],
      ...(hole ? [hole] : []),
    ],
  },
});

describe("globe surface helpers", () => {
  it("round-trips lat/lng through the three-globe projection", () => {
    for (const [lat, lng] of [
      [0, 0],
      [-15.8, -47.9],
      [51.5, -0.12],
      [-33.9, 151.2],
      [64, 179],
    ]) {
      const p = toLatLng(toXYZ(lat, lng, 100, new THREE.Vector3()));
      expect(p.lat).toBeCloseTo(lat, 6);
      expect(p.lng).toBeCloseTo(lng, 6);
    }
  });

  it("finds the country under a point, honouring holes", () => {
    const outer = square("AAA", 0, 0, 10, 10, [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
      [4, 4],
    ]);
    const inner = square("BBB", 4, 4, 6, 6);
    const hit = buildHitIndex([outer, inner]);
    expect(hit(2, 2)?.properties.iso3).toBe("AAA");
    expect(hit(5, 5)?.properties.iso3).toBe("BBB");
    expect(hit(20, 20)).toBeNull();
  });

  it("parses css colours with alpha", () => {
    expect(parseColor("rgba(236, 234, 229, 0.78)").alpha).toBeCloseTo(0.78);
    expect(parseColor("#eceae5c7").alpha).toBeCloseTo(0xc7 / 255);
    expect(parseColor("#121316").alpha).toBe(1);
  });
});
