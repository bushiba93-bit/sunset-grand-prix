// Sunset Grand Prix — every tuning number and colour in one place.
// The world is a fixed 1280x720 logical frame; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One road segment's length in world units; the camera sits this far above the road. */
export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2200;
export const LANES = 3;
export const CAMERA_HEIGHT = 1100;
/** 1 / tan(fieldOfView / 2): how deep the camera looks into the scene. */
export const CAMERA_DEPTH = 0.84;
/** How many segments ahead the renderer draws. */
export const DRAW_DISTANCE = 190;
/** Fog starts eating the road this far ahead (in segments). */
export const FOG_DENSITY = 5;

/** Laps in a race, and cars on the grid including the player. */
export const LAPS = 3;
export const RACERS = 8;

/** Player car tuning: top speed in world units per second. */
export const PLAYER = {
  maxSpeed: SEGMENT_LENGTH * 60,
  accel: (SEGMENT_LENGTH * 60) / 5,
  braking: -(SEGMENT_LENGTH * 60) / 1.2,
  decel: -(SEGMENT_LENGTH * 60) / 7,
  offRoadDecel: -(SEGMENT_LENGTH * 60) / 1.4,
  offRoadLimit: (SEGMENT_LENGTH * 60) / 4,
  /** How hard a curve shoves the car outward (times speed share squared). */
  centrifugal: 0.22,
  /** Nitro: top-speed multiplier while boosting, and how fast the tank drains / refills. */
  nitroBoost: 1.28,
  nitroDrain: 0.45,
  nitroRefill: 0.06,
};

/** Rival cars: name, colour and top speed as a share of the player's. */
export const RIVALS = [
  { name: 'Violet', color: '#8b5cf6', dark: '#5b21b6', top: 0.94 },
  { name: 'Jade', color: '#10b981', dark: '#065f46', top: 0.92 },
  { name: 'Azure', color: '#38bdf8', dark: '#0369a1', top: 0.93 },
  { name: 'Gold', color: '#fbbf24', dark: '#92400e', top: 0.91 },
  { name: 'Frost', color: '#e2e8f0', dark: '#64748b', top: 0.9 },
  { name: 'Rose', color: '#f472b6', dark: '#9d174d', top: 0.89 },
  { name: 'Shadow', color: '#475569', dark: '#1e293b', top: 0.95 },
];

export const PLAYER_CAR = { name: 'Ember', color: '#f97316', dark: '#7c2d12' };

/**
 * The track, built from sections: [enter, hold, leave, curve, height change].
 * Curve is -6 (hard left) to 6 (hard right); height is in world units over the section.
 */
export const TRACK_SECTIONS = [
  [25, 25, 25, 0, 0],
  [25, 50, 25, 2, 0],
  [20, 20, 20, 0, 0],
  [25, 50, 25, -3, 30],
  [20, 20, 20, 0, -30],
  [20, 40, 20, 4, 0],
  [20, 40, 20, -4, 0],
  [20, 30, 20, -6, 0],
  [30, 30, 30, 0, 0],
  [25, 50, 25, 3, -25],
  [25, 25, 25, 0, 25],
  [15, 15, 15, -2, 0],
  [15, 15, 15, 2, 0],
  [40, 40, 40, 0, 0],
];

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-grand-prix.best-lap';

export const PALETTE = {
  skyTop: '#2b1055',
  skyMid: '#7597de',
  skyLow: '#ff7e5f',
  horizon: '#feb47b',
  sun: '#ffd166',
  sunGlow: 'rgba(255, 209, 102, 0.35)',
  mountainFar: '#5b4a8a',
  mountainNear: '#3d2f63',
  grassLight: '#3f7d44',
  grassDark: '#386f3c',
  roadLight: '#4a4a52',
  roadDark: '#45454d',
  rumbleLight: '#e8e8e8',
  rumbleDark: '#c0392b',
  line: '#f5f5f5',
  text: '#fff7ed',
  muted: '#e7d8c8',
  panel: 'rgba(20, 12, 40, 0.72)',
  panelEdge: 'rgba(255, 255, 255, 0.25)',
  accent: '#ffb703',
  danger: '#ef4444',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
