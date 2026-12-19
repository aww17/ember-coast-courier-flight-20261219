// The island: an analytic heightfield plus seeded scenery placement.
// Everything scenic sits on terrainHeight() so nothing floats.

import { RUNWAY, TOWN, LIGHTHOUSE, WINDMILL } from './config.js';
import { makeRng, fbm } from './random.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Terrain height in metres. Sea level is 0; the island rises to ~230 m hills
// in the north, with a flat apron flattened around runway, town and harbour.
export function terrainHeight(x, z) {
  const d = Math.hypot(x * 0.82, (z + 260) * 0.94);
  const island = smooth(2150, 780, d);              // 1 inland, 0 at sea
  let h = -26 + island * 92;
  h += island * Math.max(0, fbm(x, z)) * 210 * smooth(-1500, 500, z);
  h += island * Math.max(0, fbm(x * 1.7 + 900, z * 1.7)) * 46;
  // River valley carving south from the hills to the harbour.
  const riverX = 300 + Math.sin(z * 0.0016) * 190;
  const river = Math.exp(-((x - riverX) ** 2) / (2 * 95 ** 2)) * smooth(700, -200, z) * smooth(-1900, -1100, z);
  h -= river * 42 * island;
  // Flattened aprons: runway strip, town, lighthouse point, windmill hill base.
  h = flatten(h, x, z, RUNWAY.x, (RUNWAY.z0 + RUNWAY.z1) / 2, 190, 560, 7);
  h = flatten(h, x, z, TOWN.x, TOWN.z, 330, 300, 9);
  h = flatten(h, x, z, LIGHTHOUSE.x, LIGHTHOUSE.z, 150, 150, 13);
  h = flatten(h, x, z, WINDMILL.x, WINDMILL.z, 170, 170, 58);
  return h;
}

function flatten(h, x, z, cx, cz, rx, rz, target) {
  const d = Math.hypot((x - cx) / rx, (z - cz) / rz);
  const t = smooth(1.25, 0.55, d);
  return h * (1 - t) + target * t;
}

export function isWater(x, z) { return terrainHeight(x, z) < 1.5; }

// Seeded scenery: pines on the hills, houses in town, boats in the harbour,
// clouds overhead. Each entry carries its ground height.
export function buildScenery(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const trees = [], houses = [], boats = [], clouds = [], rocks = [];

  for (let i = 0; i < 900 && trees.length < 340; i++) {
    const x = (rng() - 0.5) * 3400, z = (rng() - 0.5) * 3400 - 200;
    const h = terrainHeight(x, z);
    if (h < 14 || h > 215) continue;
    if (Math.hypot(x - TOWN.x, z - TOWN.z) < 300) continue;
    if (Math.abs(x - RUNWAY.x) < 120 && z > RUNWAY.z0 - 160 && z < RUNWAY.z1 + 160) continue;
    trees.push({ x, z, h, s: 0.75 + rng() * 0.9, tone: rng() });
  }
  // Town: two streets of houses with warm windows + a church tower.
  for (let i = 0; i < 46; i++) {
    const row = i % 3, col = Math.floor(i / 3);
    const x = TOWN.x - 210 + col * 30 + (rng() - 0.5) * 12;
    const z = TOWN.z - 120 + row * 95 + (rng() - 0.5) * 26;
    houses.push({ x, z, h: terrainHeight(x, z), w: 17 + rng() * 9, d: 15 + rng() * 8,
      ht: 13 + rng() * 15, roof: rng(), lit: 0.45 + rng() * 0.55 });
  }
  houses.push({ x: TOWN.x + 40, z: TOWN.z + 30, h: terrainHeight(TOWN.x + 40, TOWN.z + 30),
    w: 22, d: 22, ht: 58, roof: 0.9, lit: 0.8, church: true });
  for (let i = 0; i < 16; i++) {
    const x = -420 + rng() * 900, z = -1750 - rng() * 420;
    if (!isWater(x, z)) continue;
    boats.push({ x, z, s: 0.8 + rng() * 0.9, hue: rng(), phase: rng() * 6.28 });
  }
  for (let i = 0; i < 26; i++) {
    clouds.push({ x: (rng() - 0.5) * 5200, y: 620 + rng() * 420, z: (rng() - 0.5) * 5200 - 300,
      s: 130 + rng() * 230, tone: rng() });
  }
  for (let i = 0; i < 60; i++) {
    const x = (rng() - 0.5) * 3600, z = (rng() - 0.5) * 3600 - 200;
    const h = terrainHeight(x, z);
    if (h < -4 || h > 26) continue;
    rocks.push({ x, z, h: Math.max(h, -2), s: 6 + rng() * 15 });
  }
  return { trees, houses, boats, clouds, rocks };
}
