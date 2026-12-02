// The race itself: physics, rival drivers, laps, positions and nitro.
// Everything here runs on a fixed 1/60 s step, so a race replays the same way
// from the same seed, and a screenshot staged from a seed is a real race.
import {
  CAMERA_HEIGHT,
  LAPS,
  PLAYER,
  SEGMENT_LENGTH,
  STEP,
} from './config.js';
import { buildTrack, findSegment } from './track.js';
import { createRandom } from './random.js';
import { makeGrid } from './cars.js';

export const PHASE_READY = 'ready';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';
export const PHASE_RESULTS = 'results';

/** Seconds of lights before GO. */
const COUNTDOWN_SECONDS = 3.2;
/** How long after the player finishes the rivals get to cross the line. */
const FINISH_GRACE_SECONDS = 30;

/** A rival's preferred lane, -1 (left) to 1 (right). */
function laneFor(index) {
  return [-0.6, 0.6, -0.3, 0.3, -0.75, 0.75, 0][index % 7];
}

export function createWorld(seed) {
  const track = buildTrack(seed);
  const grid = makeGrid();
  const random = createRandom(seed ^ 0x9e3779b9);
  const startZ = track.startIndex * SEGMENT_LENGTH;

  const state = {
    track,
    seed,
    phase: PHASE_READY,
    countdown: COUNTDOWN_SECONDS,
    raceTime: 0,
    player: {
      distance: 0,
      offset: 0,
      speed: 0,
      steer: 0,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      nitro: 1,
      boosting: false,
      braking: false,
      offRoad: false,
      finished: false,
      finishTime: null,
    },
    rivals: [],
    position: 8,
    skyOffset: 0,
    shake: 0,
    message: '',
    messageUntil: 0,
    results: null,
    graceLeft: FINISH_GRACE_SECONDS,
  };

  function reset() {
    state.phase = PHASE_READY;
    state.countdown = COUNTDOWN_SECONDS;
    state.raceTime = 0;
    state.skyOffset = 0;
    state.shake = 0;
    state.message = '';
    state.results = null;
    state.graceLeft = FINISH_GRACE_SECONDS;
    const player = state.player;
    // The player starts last on the grid, behind the line like everyone else.
    player.distance = -8 * 320;
    player.offset = 0;
    player.speed = 0;
    player.steer = 0;
    player.lap = 1;
    player.lapStart = 0;
    player.lapTimes = [];
    player.bestLap = null;
    player.nitro = 1;
    player.boosting = false;
    player.braking = false;
    player.offRoad = false;
    player.finished = false;
    player.finishTime = null;
    state.rivals = grid.slice(1).map((car, index) => ({
      name: car.name,
      color: car.color,
      dark: car.dark,
      top: car.top,
      // The grid staggers two abreast behind the line; the player starts last.
      distance: -(index + 1) * 320 - (index % 2) * 160,
      offset: laneFor(index),
      lane: laneFor(index),
      speed: 0,
      wander: 4 + random() * 6,
      finished: false,
      finishTime: null,
    }));
    state.position = 8;
  }

  /** Where a car sits on the road, in world z, from its travelled distance. */
  function carZ(distance) {
    const z = startZ + distance;
    const wrapped = ((z % track.length) + track.length) % track.length;
    return wrapped;
  }

  /** A car's progress along the race, for ranking: distance travelled. */
  function progressOf(car) {
    return car.distance;
  }

  function rank() {
    let place = 1;
    for (const rival of state.rivals) {
      if (progressOf(rival) > progressOf(state.player)) place += 1;
    }
    return place;
  }

  /** How much the road ahead bends, 0 (straight) to 1 (hairpin). */
  function curveAhead(distance, lookAhead) {
    const segment = findSegment(track, carZ(distance + lookAhead * SEGMENT_LENGTH));
    return Math.min(1, Math.abs(segment.curve) / 6);
  }

  function updateRival(rival, dt) {
    const topSpeed = PLAYER.maxSpeed * rival.top;
    const bend = curveAhead(rival.distance, 6);
    let target = topSpeed * (1 - bend * 0.55);
    // Ease off behind a slower car ahead instead of driving through it.
    for (const other of state.rivals) {
      if (other === rival) continue;
      const gap = other.distance - rival.distance;
      if (gap > 0 && gap < 900 && Math.abs(other.offset - rival.offset) < 0.45) {
        target = Math.min(target, other.speed * 0.98);
      }
    }
    const gapToPlayer = state.player.distance - rival.distance;
    if (gapToPlayer > 0 && gapToPlayer < 900 && Math.abs(state.player.offset - rival.offset) < 0.45) {
      target = Math.min(target, state.player.speed * 0.98);
    }
    if (rival.speed < target) rival.speed = Math.min(target, rival.speed + PLAYER.accel * 0.9 * dt);
    else rival.speed = Math.max(target, rival.speed + PLAYER.braking * 0.6 * dt);
    // Wander across the lane, and shy away from a car alongside.
    rival.wander -= dt;
    if (rival.wander <= 0) {
      rival.wander = 4 + random() * 6;
      rival.lane = Math.max(-0.8, Math.min(0.8, rival.lane + (random() - 0.5) * 0.7));
    }
    let want = rival.lane;
    for (const other of state.rivals) {
      if (other === rival) continue;
      const gap = other.distance - rival.distance;
      if (gap > -200 && gap < 700 && Math.abs(other.offset - rival.offset) < 0.5) {
        want = other.offset > 0 ? -0.7 : 0.7;
      }
    }
    rival.offset += (want - rival.offset) * Math.min(1, dt * 1.2);
    rival.distance += rival.speed * dt;
    if (!rival.finished && rival.distance >= LAPS * track.length) {
      rival.finished = true;
      rival.finishTime = state.raceTime;
    }
  }

  function updatePlayer(input, dt) {
    const player = state.player;
    const segment = findSegment(track, carZ(player.distance));
    const speedShare = player.speed / PLAYER.maxSpeed;
    const dx = dt * 2 * speedShare;

    // Steering, smoothed so the car leans instead of snapping.
    const targetSteer = input.steer || 0;
    player.steer += (targetSteer - player.steer) * Math.min(1, dt * 10);
    player.offset += dx * player.steer * 1.5;
    // A bend shoves the car outward; braking early is what wins corners.
    player.offset -= dx * speedShare * segment.curve * PLAYER.centrifugal;
    player.offRoad = Math.abs(player.offset) > 1;
    if (player.offset < -2.4) player.offset = -2.4;
    if (player.offset > 2.4) player.offset = 2.4;

    // Speed: throttle, brake, coast, and the gravel's drag.
    player.braking = !!input.brake;
    const wantNitro = !!input.nitro && player.nitro > 0.02 && player.speed > PLAYER.maxSpeed * 0.2;
    player.boosting = wantNitro;
    const top = wantNitro ? PLAYER.maxSpeed * PLAYER.nitroBoost : PLAYER.maxSpeed;
    if (input.throttle) {
      player.speed += PLAYER.accel * (wantNitro ? 1.5 : 1) * dt;
    } else if (input.brake) {
      player.speed += PLAYER.braking * dt;
    } else {
      player.speed += PLAYER.decel * dt;
    }
    if (player.offRoad && player.speed > PLAYER.offRoadLimit) {
      player.speed += PLAYER.offRoadDecel * dt;
    }
    if (player.speed > top) player.speed = Math.max(top, player.speed + PLAYER.braking * dt);
    if (player.speed < 0) player.speed = 0;

    // Nitro: drains while boosting, refills gently, tops up on a lap.
    if (wantNitro) player.nitro = Math.max(0, player.nitro - PLAYER.nitroDrain * dt);
    else player.nitro = Math.min(1, player.nitro + PLAYER.nitroRefill * dt);

    // Bumping a rival: scrub speed, shove sideways, never pass through.
    for (const rival of state.rivals) {
      const gap = rival.distance - player.distance;
      if (Math.abs(gap) < SEGMENT_LENGTH * 1.6 && Math.abs(rival.offset - player.offset) < 0.42) {
        if (player.speed > rival.speed) {
          player.speed = Math.max(rival.speed * 0.92, player.speed * 0.55);
          player.offset += (player.offset < rival.offset ? -1 : 1) * 0.12;
          state.shake = 0.35;
        }
      }
    }

    player.distance += player.speed * dt;
    state.skyOffset += segment.curve * speedShare * dt * 0.35;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (player.offRoad && player.speed > PLAYER.maxSpeed * 0.15) state.shake = Math.max(state.shake, 0.12);

    // Laps: every full loop of the track is a lap (only while still racing).
    if (!player.finished) {
      const lap = Math.floor(player.distance / track.length) + 1;
      if (lap !== player.lap && player.distance > 0) {
        const lapTime = state.raceTime - player.lapStart;
        player.lapTimes.push(lapTime);
        if (player.bestLap === null || lapTime < player.bestLap) player.bestLap = lapTime;
        player.lapStart = state.raceTime;
        player.lap = Math.min(lap, LAPS);
        if (lap <= LAPS) {
          player.nitro = 1;
          state.message = lap === LAPS ? 'FINAL LAP' : `LAP ${lap}`;
          state.messageUntil = state.raceTime + 2;
        }
      }
    }
    if (!player.finished && player.distance >= LAPS * track.length) {
      player.finished = true;
      player.finishTime = state.raceTime;
      state.phase = PHASE_DONE;
      state.message = 'FINISH!';
      state.messageUntil = state.raceTime + 3;
    }
    state.position = rank();
  }

  function finishResults() {
    const entries = [
      {
        name: 'Ember (YOU)',
        color: '#f97316',
        time: state.player.finishTime,
        isPlayer: true,
      },
    ];
    for (const rival of state.rivals) {
      entries.push({ name: rival.name, color: rival.color, time: rival.finishTime, isPlayer: false });
    }
    // Anyone who never crossed gets a projected time from where they stopped.
    entries.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
    state.results = entries;
    state.phase = PHASE_RESULTS;
  }

  /**
   * Advance the world one fixed step. `input` is { steer, throttle, brake, nitro }.
   * Returns 'lap' when the player starts a new lap, 'finish' when they cross
   * the line for the last time, '' otherwise.
   */
  function step(input, dt) {
    const beforeLap = state.player.lap;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.raceTime = 0;
        state.player.lapStart = 0;
        state.message = 'GO!';
        state.messageUntil = 1;
      }
      return '';
    }
    if (state.phase === PHASE_RACE || state.phase === PHASE_DONE) {
      state.raceTime += dt;
      updatePlayer(input, dt);
      for (const rival of state.rivals) updateRival(rival, dt);
      if (state.phase === PHASE_DONE) {
        state.graceLeft -= dt;
        const allDone = state.rivals.every((rival) => rival.finished);
        if (allDone || state.graceLeft <= 0) {
          for (const rival of state.rivals) {
            if (!rival.finished) {
              const gap = LAPS * track.length - rival.distance;
              rival.finishTime = state.raceTime + gap / Math.max(1, rival.speed);
              rival.finished = true;
            }
          }
          finishResults();
          return 'finish';
        }
      }
      if (state.player.lap !== beforeLap) return 'lap';
      if (state.player.finished) return 'finish';
    }
    return '';
  }

  function startRace() {
    reset();
    state.phase = PHASE_COUNTDOWN;
  }

  reset();
  return {
    state,
    track,
    startZ,
    reset,
    startRace,
    step,
    carZ,
    /** The player's speed in km/h for the dashboard. */
    speedKmh() {
      return Math.round((state.player.speed / PLAYER.maxSpeed) * 320);
    },
    /** Seconds formatted m:ss.mmm for lap and race times. */
    formatTime,
  };
}

/** Format seconds as m:ss.mmm (or --:--.--- when null). */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Ordinal for a race position: 1st, 2nd, 3rd, 4th… */
export function ordinal(place) {
  if (place === 1) return '1st';
  if (place === 2) return '2nd';
  if (place === 3) return '3rd';
  return `${place}th`;
}

export { CAMERA_HEIGHT, STEP };
