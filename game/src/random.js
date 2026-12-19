// Deterministic seeded RNG (mulberry32) so the island, scenery and shot
// scenes are identical on every load for a given ?seed=.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise from layered sines: cheap and deterministic.
export function fbm(x, z) {
  return (
    Math.sin(x * 0.0016 + z * 0.0011) * 0.55 +
    Math.sin(x * 0.0042 - z * 0.0031 + 1.7) * 0.28 +
    Math.sin((x + z) * 0.0091 + 4.2) * 0.17
  );
}
