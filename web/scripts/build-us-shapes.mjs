// Builds lib/us-shapes.json: every state's outline, already projected (Albers USA, with Alaska
// and Hawaii inset), simplified and rounded, for the home page's 3D map.
// Source: us-atlas 3 (ISC licence), from the US Census Bureau's cartographic boundary files.
// Run from web/: node scripts/build-us-shapes.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topology = require("us-atlas/states-albers-10m.json");

const NAMES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
  KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
  MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
  NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
  OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
}; // prettier-ignore
const CODE = Object.fromEntries(Object.entries(NAMES).map(([code, name]) => [name, code]));

const TOLERANCE = 0.7; // map units (the projection is about 975 wide)
const MIN_AREA = 6; // drop specks of islands smaller than this, keeping each state's largest part

function area(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] - ring[i][0]) * (ring[j][1] + ring[i][1]);
  }
  return sum / 2;
}

function simplify(points, tolerance) {
  if (points.length < 4) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy) || 1;
    let far = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * points[i][0] - dx * points[i][1] + bx * ay - by * ax) / length;
      if (d > far) [far, index] = [d, i];
    }
    if (far > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

// A ring is closed (its first point is its last), so split it at the point farthest from the
// start and simplify the two halves.
function simplifyRing(ring, tolerance) {
  let far = 0;
  let split = 0;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > far) [far, split] = [d, i];
  }
  const first = simplify(ring.slice(0, split + 1), tolerance);
  const second = simplify(ring.slice(split), tolerance);
  return [...first, ...second.slice(1)];
}

const round = (n) => Math.round(n * 10) / 10;
const out = {};
for (const state of feature(topology, topology.objects.states).features) {
  const code = CODE[state.properties.name];
  if (!code) continue;
  const polygons = state.geometry.type === "Polygon" ? [state.geometry.coordinates] : state.geometry.coordinates;
  const largest = Math.max(...polygons.map((polygon) => Math.abs(area(polygon[0]))));
  out[code] = polygons
    .filter((polygon) => Math.abs(area(polygon[0])) >= Math.min(MIN_AREA, largest))
    .map((polygon) =>
      polygon
        .map((ring) => simplifyRing(ring, TOLERANCE).map(([x, y]) => [round(x), round(y)]))
        .filter((ring) => ring.length >= 4),
    );
}
writeFileSync("lib/us-shapes.json", JSON.stringify({ source: "us-atlas 3.0.1 states-albers-10m (US Census Bureau), simplified", bbox: [0, 0, 975, 610], states: out }));
console.log(Object.keys(out).length, "states,", readFileSync("lib/us-shapes.json").length, "bytes");
