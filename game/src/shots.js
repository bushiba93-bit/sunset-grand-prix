// The screenshot scenes behind ?shot=start|play|battle|end. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by a simple
// autopilot (brake for the bend ahead, steer for the road's centre, shy away
// from a car alongside), so the frame is what a real race looks like and the
// same seed always gives the same frame.
import { PLAYER, STEP } from './config.js';
import { findSegment } from './track.js';
import {
  PHASE_COUNTDOWN,
  PHASE_DONE,
  PHASE_RACE,
  PHASE_RESULTS,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 42;
const BATTLE_SECONDS = 14;
const END_LIMIT_SECONDS = 300;

/**
 * Drive like a decent club racer: full throttle on the straights, brake for
 * the bend ahead, aim for the middle of the road, and never sit on a rival.
 * `skill` 0..1: how early it brakes and how fast it dares to go.
 */
export function autopilot(world, skill) {
  const { state, track } = world;
  const player = state.player;
  // The bend under the car steers it; the worst bend coming up brakes it.
  // Braking looks far ahead (a fast car needs ~25 segments to shed speed),
  // steering reads the road right here, never a bend still seconds away.
  const here = findSegment(track, world.carZ(player.distance));
  let worstBend = 0;
  for (let i = 1; i <= 28; i += 1) {
    const coming = findSegment(track, world.carZ(player.distance + i * 200));
    worstBend = Math.max(worstBend, Math.abs(coming.curve) / 6);
  }
  const wantSpeed = 1 - worstBend * (0.65 - skill * 0.2);
  const speedShare = player.speed / PLAYER.maxSpeed;
  // Steer for the inside of the bend under the car, leaning with the road so
  // the centrifugal shove never wins: the curve term steers INTO the bend.
  let wantOffset = here.curve * 0.15;
  // Shy away from a rival just ahead.
  for (const rival of state.rivals) {
    const gap = rival.distance - player.distance;
    if (gap > 0 && gap < 1400 && Math.abs(rival.offset - player.offset) < 0.5) {
      wantOffset = rival.offset > 0 ? -0.7 : 0.7;
    }
  }
  const steer = Math.max(-1, Math.min(1, (wantOffset - player.offset) * 1.8 + here.curve * 0.15 * speedShare));
  return {
    steer,
    throttle: speedShare < wantSpeed,
    brake: speedShare > wantSpeed + 0.05,
    nitro: skill > 0.6 && worstBend < 0.1 && speedShare > 0.6,
  };
}

/** Run the world forward `seconds` of race time under the autopilot. */
function drive(world, seconds, skill) {
  world.startRace();
  // The lights: step through the countdown, then race.
  let guard = 0;
  while (world.state.phase === PHASE_COUNTDOWN && guard < 600) {
    world.step({ steer: 0, throttle: false, brake: false, nitro: false }, STEP);
    guard += 1;
  }
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.phase === PHASE_RESULTS || world.state.phase === PHASE_DONE) break;
    world.step(autopilot(world, skill), STEP);
  }
}

/**
 * Set `world` to the named scene (start, play, battle or end; any other name
 * is start) and return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step({ steer: 0, throttle: false, brake: false, nitro: false }, STEP);
    }
    return { screen: SCREEN_TITLE, best: null };
  }
  if (name === 'battle') {
    drive(world, BATTLE_SECONDS, 0.85);
    return { screen: SCREEN_PLAY, best: world.state.player.bestLap };
  }
  if (name === 'play') {
    drive(world, PLAY_SECONDS, 0.9);
    return { screen: SCREEN_PLAY, best: world.state.player.bestLap };
  }
  // End: a hurried driver (late braking, narrow vision) races to the line.
  drive(world, END_LIMIT_SECONDS, 0.5);
  // If the driver still has not finished, let the race run out on the clock.
  let guard = 0;
  while (world.state.phase !== PHASE_RESULTS && guard < 6000) {
    world.step(autopilot(world, 0.5), STEP);
    guard += 1;
  }
  return { screen: SCREEN_OVER, best: world.state.player.bestLap };
}

export { PHASE_COUNTDOWN, PHASE_RACE, PHASE_DONE, PHASE_RESULTS };
