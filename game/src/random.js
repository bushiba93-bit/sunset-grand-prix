// A tiny seeded random generator (mulberry32), so a track built from a seed is
// always the same track, and a screenshot staged from a seed is always the same frame.

/** Make a generator from a 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [min, max] from the generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one item from a list. */
export function randomChoice(random, list) {
  return list[Math.floor(random() * list.length)];
}
