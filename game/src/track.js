// The track: a loop of road segments with curves, hills and roadside scenery.
// A segment is a slice of road SEGMENT_LENGTH long; its curve bends the road,
// its height lifts it, and its sprites are the trees, signs and stands beside it.
import {
  CAMERA_DEPTH,
  DRAW_DISTANCE,
  FOG_DENSITY,
  LANES,
  ROAD_WIDTH,
  SEGMENT_LENGTH,
  TRACK_SECTIONS,
} from './config.js';
import { createRandom, randomInt } from './random.js';

/** Sprite kinds the renderer knows how to draw. */
export const SPRITE_TREE = 'tree';
export const SPRITE_PINE = 'pine';
export const SPRITE_SIGN = 'sign';
export const SPRITE_STAND = 'stand';
export const SPRITE_GANTRY = 'gantry';
export const SPRITE_FLAG = 'flag';

function lastY(track) {
  return track.length === 0 ? 0 : track[track.length - 1].p2.world.y;
}

/** Ease a value in, hold it, ease it out: the classic road-section shape. */
function easeIn(a, b, percent) {
  return a + (b - a) * percent * percent;
}
function easeInOut(a, b, percent) {
  return a + (b - a) * (-Math.cos(percent * Math.PI) / 2 + 0.5);
}

function addSegment(track, curve, y) {
  const index = track.length;
  track.push({
    index,
    curve,
    p1: { world: { x: 0, y: lastY(track), z: index * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (index + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    cars: [],
    fog: 0,
    clip: 0,
  });
}

/** One section of road: enter (ease in), hold, leave (ease out). */
function addRoad(track, enter, hold, leave, curve, dy) {
  const startY = lastY(track);
  const endY = startY + dy;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n += 1) {
    addSegment(track, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  }
  for (let n = 0; n < hold; n += 1) {
    addSegment(track, curve, easeInOut(startY, endY, (enter + n) / total));
  }
  for (let n = 0; n < leave; n += 1) {
    addSegment(track, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
}

/** Scatter scenery along the track from a seeded generator. */
function decorate(track, random) {
  const count = track.length;
  for (let index = 0; index < count; index += 1) {
    const segment = track[index];
    // Trees line both sides most of the way, denser on straights.
    if (random() < 0.55) {
      const side = random() < 0.5 ? -1 : 1;
      const offset = side * (2.5 + random() * 3.0);
      segment.sprites.push({
        type: random() < 0.6 ? SPRITE_TREE : SPRITE_PINE,
        offset,
        variant: random(),
      });
    }
    if (random() < 0.1) {
      const side = random() < 0.5 ? -1 : 1;
      segment.sprites.push({ type: SPRITE_TREE, offset: -side * (2.4 + random() * 2.5), variant: random() });
    }
    // Corner warning signs just before a bend starts.
    if (index > 4 && Math.abs(segment.curve) > 0.5 && Math.abs(track[index - 1].curve) <= 0.5) {
      segment.sprites.push({ type: SPRITE_SIGN, offset: segment.curve > 0 ? 1.6 : -1.6, variant: segment.curve > 0 ? 1 : -1 });
    }
  }
  // Grandstands and flags crowd the start/finish straight.
  for (let index = 2; index < 22; index += 4) {
    track[index].sprites.push({ type: SPRITE_STAND, offset: -2.6, variant: index % 8 === 2 ? 0 : 1 });
    track[index + 1].sprites.push({ type: SPRITE_FLAG, offset: 2.4, variant: (index / 4) % 2 });
  }
  // The start gantry straddles the finish line.
  track[25].sprites.push({ type: SPRITE_GANTRY, offset: 0, variant: 0 });
  track[25].isFinish = true;
}

/** Build the whole track from a seed. Returns { segments, length, startIndex }. */
export function buildTrack(seed) {
  const track = [];
  for (const section of TRACK_SECTIONS) {
    addRoad(track, section[0], section[1], section[2], section[3], section[4]);
  }
  decorate(track, createRandom(seed));
  return {
    segments: track,
    length: track.length * SEGMENT_LENGTH,
    /** The segment the start/finish line sits on. */
    startIndex: 25,
    segmentCount: track.length,
  };
}

/** The segment a z position along the track falls in (the track loops). */
export function findSegment(track, z) {
  const count = track.segments.length;
  const index = Math.floor(z / SEGMENT_LENGTH) % count;
  return track.segments[(index + count) % count];
}

/**
 * Project a world point into screen space from the camera, the way a
 * perspective camera does: scale shrinks with depth, x spreads with scale.
 */
export function project(point, cameraX, cameraY, cameraZ, width, height) {
  point.camera.x = (point.world.x || 0) - cameraX;
  point.camera.y = (point.world.y || 0) - cameraY;
  point.camera.z = (point.world.z || 0) - cameraZ;
  point.screen.scale = CAMERA_DEPTH / Math.max(1, point.camera.z);
  point.screen.x = Math.round(width / 2 + point.screen.scale * point.camera.x * (width / 2));
  point.screen.y = Math.round(height / 2 - point.screen.scale * point.camera.y * (height / 2));
  point.screen.w = Math.round(point.screen.scale * ROAD_WIDTH * (width / 2));
}

/** Fog thickness at a segment this far ahead, 0 (clear) to 1 (gone). */
export function fogAt(n) {
  if (n < DRAW_DISTANCE - FOG_DENSITY * 10) return 0;
  return Math.min(1, (n - (DRAW_DISTANCE - FOG_DENSITY * 10)) / (FOG_DENSITY * 10));
}

/** How much of the road is visible from the player's lateral position. */
export function roadHalfWidth() {
  return ROAD_WIDTH;
}

export { LANES };
