// The renderer: a pseudo-3D road, the way the old arcade racers did it.
// The road is drawn segment by segment from far to near, each projected with
// a perspective camera; sprites and rival cars ride on the segments; the
// player's car, the dashboard and the menus are drawn in screen space.
import {
  CAMERA_DEPTH,
  CAMERA_HEIGHT,
  DRAW_DISTANCE,
  FONT,
  LAPS,
  PALETTE,
  PLAYER,
  ROAD_WIDTH,
  SEGMENT_LENGTH,
  VIEW,
} from './config.js';
import { findSegment, fogAt, project, SPRITE_FLAG, SPRITE_GANTRY, SPRITE_PINE, SPRITE_SIGN, SPRITE_STAND, SPRITE_TREE } from './track.js';
import { drawCar } from './cars.js';
import { formatTime, ordinal, PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE, PHASE_READY, PHASE_RESULTS } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const { width: W, height: H } = VIEW;

/** Mountains and clouds, placed once from a fixed seed so the sky never jumps. */
function skyline(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const peaks = (count, base, vary) => {
    const points = [];
    for (let i = 0; i <= count; i += 1) points.push(base + next() * vary);
    return points;
  };
  return {
    far: peaks(14, 60, 90),
    near: peaks(10, 30, 70),
    clouds: Array.from({ length: 6 }, () => ({ x: next(), y: 0.08 + next() * 0.2, s: 0.5 + next() * 0.9 })),
  };
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const sky = skyline(20261203);
  let minimap = null;
  let buttons = [];

  /** The track's centreline, drawn as a closed loop: heading turns with the
   * road's curves, so the map reads like a real circuit outline. */
  function trackMap(track) {
    if (minimap && minimap.track === track) return minimap;
    const totalCurve = track.segments.reduce((sum, s) => sum + s.curve, 0);
    const turn = (Math.PI * 2) / Math.max(1, Math.abs(totalCurve));
    let heading = 0;
    let x = 0;
    let y = 0;
    const raw = [];
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    for (let n = 0; n < track.segments.length; n += 1) {
      raw.push({ x, y });
      heading += track.segments[n].curve * turn * (totalCurve < 0 ? -1 : 1);
      x += Math.cos(heading) * 4;
      y += Math.sin(heading) * 4;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const boxW = 190;
    const boxH = 130;
    const scale = Math.min((boxW - 16) / Math.max(1, maxX - minX), (boxH - 12) / Math.max(1, maxY - minY));
    minimap = {
      track,
      points: raw.map((p) => ({
        x: (p.x - minX) * scale + 8,
        y: (p.y - minY) * scale + 6,
      })),
      boxW,
      boxH,
    };
    return minimap;
  }

  function drawSky(state, phase) {
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H * 0.62 + 2);
    // The sun hangs low and slides with the road's bends.
    const sunX = W / 2 - state.skyOffset * 260;
    const sunY = H * 0.52;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();
    // Two mountain ridges, far one drifting slower than the near one.
    for (const [layer, color, baseY, amp] of [
      [sky.far, PALETTE.mountainFar, H * 0.58, 1],
      [sky.near, PALETTE.mountainNear, H * 0.6, 1],
    ]) {
      const shift = (state.skyOffset * (layer === sky.far ? 60 : 140)) % (W / layer.length);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-W / layer.length, baseY);
      for (let i = 0; i <= layer.length; i += 1) {
        const px = i * (W / layer.length) - shift;
        ctx.lineTo(px, baseY - layer[i % layer.length] * amp);
      }
      ctx.lineTo(W + W / layer.length, baseY);
      ctx.lineTo(W + W / layer.length, H * 0.62);
      ctx.lineTo(-W / layer.length, H * 0.62);
      ctx.closePath();
      ctx.fill();
    }
    // Clouds drift with the race.
    ctx.fillStyle = 'rgba(255, 236, 220, 0.75)';
    for (const cloud of sky.clouds) {
      const cx = (((cloud.x + state.raceTime * 0.002 - state.skyOffset * 0.05) % 1) + 1) % 1 * W;
      const cy = cloud.y * H;
      const s = cloud.s;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * s, cy + 4 * s, 34 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    void phase;
  }

  function drawRoadSegment(segment, playerX) {
    const p1 = segment.p1.screen;
    const p2 = segment.p2.screen;
    const alternate = Math.floor(segment.index / 3) % 2 === 0;
    // Grass.
    ctx.fillStyle = alternate ? PALETTE.grassLight : PALETTE.grassDark;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    // Rumble strips.
    const r1 = p1.w / 7;
    const r2 = p2.w / 7;
    polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, alternate ? PALETTE.rumbleLight : PALETTE.rumbleDark);
    polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, alternate ? PALETTE.rumbleLight : PALETTE.rumbleDark);
    // Road.
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, alternate ? PALETTE.roadLight : PALETTE.roadDark);
    // Lane markers.
    if (alternate) {
      const laneW1 = (p1.w * 2) / 3;
      const laneW2 = (p2.w * 2) / 3;
      const laneX1 = p1.x - laneW1 / 2;
      const laneX2 = p2.x - laneW2 / 2;
      const lineW1 = Math.max(1, p1.w / 60);
      const lineW2 = Math.max(1, p2.w / 60);
      polygon(ctx, laneX1 - lineW1, p1.y, laneX1 + lineW1, p1.y, laneX2 + lineW2, p2.y, laneX2 - lineW2, p2.y, PALETTE.line);
      const laneXR1 = p1.x + laneW1 / 2;
      const laneXR2 = p2.x + laneW2 / 2;
      polygon(ctx, laneXR1 - lineW1, p1.y, laneXR1 + lineW1, p1.y, laneXR2 + lineW2, p2.y, laneXR2 - lineW2, p2.y, PALETTE.line);
    }
    // The chequered finish line.
    if (segment.isFinish) {
      const squares = 12;
      for (let i = 0; i < squares; i += 1) {
        const t0 = i / squares;
        const t1 = (i + 1) / squares;
        const x1 = p1.x - p1.w + t0 * p1.w * 2;
        const x2 = p1.x - p1.w + t1 * p1.w * 2;
        const x3 = p2.x - p2.w + t1 * p2.w * 2;
        const x4 = p2.x - p2.w + t0 * p2.w * 2;
        polygon(ctx, x1, p1.y, x2, p1.y, x3, p2.y, x4, p2.y, i % 2 === 0 ? '#f8fafc' : '#111827');
      }
    }
    // Sunset haze swallows the far road.
    if (segment.fog > 0.02) {
      ctx.fillStyle = `rgba(255, 170, 110, ${segment.fog * 0.55})`;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    }
    void playerX;
  }

  function drawSprite(sprite, segment) {
    const scale = segment.p1.screen.scale;
    if (scale <= 0) return;
    const destX = segment.p1.screen.x + scale * sprite.offset * ROAD_WIDTH * (W / 2);
    const destY = segment.p1.screen.y;
    const baseW = scale * 750 * (W / 2);
    if (baseW < 2) return;
    ctx.save();
    if (sprite.type === SPRITE_TREE || sprite.type === SPRITE_PINE) {
      const h = baseW * (sprite.type === SPRITE_PINE ? 2.1 : 1.5);
      const w = baseW * 0.9;
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(destX - w * 0.05, destY - h * 0.25, w * 0.1, h * 0.25);
      if (sprite.type === SPRITE_PINE) {
        ctx.fillStyle = sprite.variant > 0.5 ? '#14532d' : '#166534';
        for (let i = 0; i < 3; i += 1) {
          const tierW = w * (1 - i * 0.28);
          const tierY = destY - h * (0.25 + i * 0.3);
          ctx.beginPath();
          ctx.moveTo(destX - tierW / 2, tierY);
          ctx.lineTo(destX, tierY - h * 0.34);
          ctx.lineTo(destX + tierW / 2, tierY);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        ctx.fillStyle = sprite.variant > 0.5 ? '#15803d' : '#22c55e';
        ctx.beginPath();
        ctx.arc(destX, destY - h * 0.62, w * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(destX - w * 0.3, destY - h * 0.4, w * 0.34, 0, Math.PI * 2);
        ctx.arc(destX + w * 0.3, destY - h * 0.4, w * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sprite.type === SPRITE_SIGN) {
      const h = baseW * 1.1;
      const w = baseW * 0.9;
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(destX - w * 0.04, destY - h * 0.5, w * 0.08, h * 0.5);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = Math.max(1, w * 0.06);
      ctx.beginPath();
      ctx.roundRect(destX - w / 2, destY - h, w, h * 0.5, w * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      const dir = sprite.variant >= 0 ? 1 : -1;
      ctx.moveTo(destX - dir * w * 0.28, destY - h * 0.88);
      ctx.lineTo(destX + dir * w * 0.28, destY - h * 0.75);
      ctx.lineTo(destX - dir * w * 0.28, destY - h * 0.62);
      ctx.closePath();
      ctx.fill();
    } else if (sprite.type === SPRITE_STAND) {
      const h = baseW * 1.4;
      const w = baseW * 2.6;
      ctx.fillStyle = '#334155';
      ctx.fillRect(destX - w / 2, destY - h, w, h);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(destX - w / 2, destY - h, w, h * 0.14);
      const rows = 3;
      const cols = 8;
      const crowd = ['#f472b6', '#38bdf8', '#fbbf24', '#e2e8f0', '#a78bfa'];
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          ctx.fillStyle = crowd[(r * cols + c + (sprite.variant > 0.5 ? 2 : 0)) % crowd.length];
          ctx.fillRect(destX - w / 2 + (c + 0.5) * (w / cols) - w * 0.015, destY - h * 0.78 + r * h * 0.22, w * 0.03, h * 0.14);
        }
      }
    } else if (sprite.type === SPRITE_GANTRY) {
      const h = baseW * 0.85;
      const w = baseW * 2.4;
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(destX - w / 2, destY - h, w * 0.05, h);
      ctx.fillRect(destX + w / 2 - w * 0.05, destY - h, w * 0.05, h);
      ctx.fillStyle = '#111827';
      ctx.fillRect(destX - w / 2, destY - h, w, h * 0.32);
      if (baseW > 40) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = `bold ${Math.max(8, h * 0.2)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SUNSET GP', destX, destY - h * 0.84);
        // Chequered trim under the banner.
        const squares = 16;
        for (let i = 0; i < squares; i += 1) {
          ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#111827';
          ctx.fillRect(destX - w / 2 + (i * w) / squares, destY - h * 0.68, w / squares, h * 0.08);
        }
      }
    } else if (sprite.type === SPRITE_FLAG) {
      const h = baseW * 1.6;
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = Math.max(1, baseW * 0.05);
      ctx.beginPath();
      ctx.moveTo(destX, destY);
      ctx.lineTo(destX, destY - h);
      ctx.stroke();
      ctx.fillStyle = sprite.variant > 0.5 ? '#f97316' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(destX, destY - h);
      ctx.lineTo(destX + baseW * 0.7, destY - h * 0.82);
      ctx.lineTo(destX, destY - h * 0.64);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRoad(state) {
    const track = state.track;
    const player = state.player;
    const playerZ = worldZ(state, player.distance);
    const baseSegment = findSegment(track, playerZ);
    const basePercent = ((playerZ % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
    const playerSegment = findSegment(track, playerZ);
    const playerY = playerSegment.p1.world.y + (playerSegment.p2.world.y - playerSegment.p1.world.y) * basePercent;
    let maxY = H;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const count = track.segments.length;

    for (let n = 0; n < DRAW_DISTANCE; n += 1) {
      const segment = track.segments[(baseSegment.index + n) % count];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = fogAt(n);
      segment.clip = maxY;
      const cameraZ = playerZ - (segment.looped ? track.length : 0);
      project(segment.p1, player.offset * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, cameraZ, W, H);
      project(segment.p2, player.offset * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, cameraZ, W, H);
      x += dx;
      dx += segment.curve;
      if (
        segment.p1.camera.z <= CAMERA_DEPTH ||
        segment.p2.screen.y >= segment.p1.screen.y ||
        segment.p2.screen.y >= maxY
      ) {
        continue;
      }
      drawRoadSegment(segment, player.offset);
      maxY = segment.p2.screen.y;
    }

    // Rivals and scenery, far to near, clipped by the hills in front of them.
    const rivalsHere = [];
    for (const rival of state.rivals) {
      const rel = wrapDistance(rival.distance - player.distance, track.length);
      if (rel > 0 && rel < DRAW_DISTANCE * SEGMENT_LENGTH) {
        rivalsHere.push({ rival, rel });
      }
    }
    rivalsHere.sort((a, b) => b.rel - a.rel);
    let rivalCursor = 0;
    for (let n = DRAW_DISTANCE - 1; n >= 0; n -= 1) {
      const segment = track.segments[(baseSegment.index + n) % count];
      if (segment.p1.camera.z <= CAMERA_DEPTH) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, segment.clip);
      ctx.clip();
      for (const sprite of segment.sprites) drawSprite(sprite, segment);
      while (rivalCursor < rivalsHere.length) {
        const entry = rivalsHere[rivalCursor];
        const segIndex = Math.floor(entry.rel / SEGMENT_LENGTH);
        if (segIndex > n) break;
        if (segIndex === n) {
          drawRivalCar(entry.rival, segment, state);
          rivalCursor += 1;
        } else break;
      }
      ctx.restore();
    }
  }

  function drawRivalCar(rival, segment, state) {
    const scale = segment.p1.screen.scale;
    if (scale <= 0) return;
    const carW = scale * 340 * (W / 2);
    const carH = carW * 0.58;
    const carX = segment.p1.screen.x + scale * rival.offset * ROAD_WIDTH * (W / 2);
    const carY = segment.p1.screen.y;
    drawCar(ctx, carX, carY, carW, carH, rival.color, rival.dark, 0, false, false);
    void state;
  }

  /** Distance wrapped to (-length/2, length/2], so cars behind show behind. */
  function wrapDistance(d, length) {
    let wrapped = ((d % length) + length) % length;
    if (wrapped > length / 2) wrapped -= length;
    return wrapped;
  }

  /** World z of a travelled distance (the track loops). */
  function worldZ(state, distance) {
    const startZ = state.track.startIndex * SEGMENT_LENGTH;
    const z = startZ + distance;
    const wrapped = ((z % state.track.length) + state.track.length) % state.track.length;
    return wrapped;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();
  }

  function drawHud(state, screen, bestLap) {
    const player = state.player;
    // Lap and times, top left.
    panel(18, 16, 250, 96);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 34, 52);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`TIME ${formatTime(state.raceTime)}`, 34, 80);
    ctx.fillText(`BEST ${formatTime(player.bestLap ?? bestLap)}`, 34, 102);
    // Position, top centre.
    panel(W / 2 - 90, 16, 180, 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(ordinal(state.position), W / 2, 62);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`of ${state.rivals.length + 1} cars`, W / 2, 92);
    // Speed, top right.
    panel(W - 268, 16, 250, 118);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 46px ${FONT}`;
    ctx.fillText(`${Math.round((player.speed / PLAYER.maxSpeed) * 320)}`, W - 92, 66);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', W - 34, 66);
    // Nitro bar under the speed.
    const barX = W - 250;
    const barY = 84;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, 214, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.boosting ? '#38bdf8' : PALETTE.accent;
    ctx.beginPath();
    ctx.roundRect(barX, barY, 214 * player.nitro, 12, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('NITRO — SPACE', barX, barY + 30);
    // Minimap, bottom right.
    const map = trackMap(state.track);
    const mapX = W - map.boxW - 28;
    const mapY = H - map.boxH - 24;
    panel(mapX - 10, mapY - 10, map.boxW + 20, map.boxH + 20);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    map.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(mapX + p.x, mapY + p.y);
      else ctx.lineTo(mapX + p.x, mapY + p.y);
    });
    ctx.closePath();
    ctx.stroke();
    const dot = (distance, color, radius) => {
      const t = ((distance % state.track.length) + state.track.length) % state.track.length;
      const idx = Math.floor(t / SEGMENT_LENGTH);
      const p = map.points[idx % map.points.length];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mapX + p.x, mapY + p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const rival of state.rivals) dot(rival.distance, '#ffffff', 3.5);
    dot(player.distance, '#f97316', 5);
    // Centre messages: countdown, lap calls, finish.
    if (state.phase === PHASE_COUNTDOWN) {
      const lights = Math.max(1, Math.min(3, Math.ceil(state.countdown)));
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        const cx = W / 2 + (i - 1) * 84;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(cx, 190, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 64px ${FONT}`;
      ctx.fillText(String(lights), W / 2, 300);
    } else if (state.message && state.raceTime < state.messageUntil) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `800 58px ${FONT}`;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(state.message, W / 2, 300);
      ctx.shadowBlur = 0;
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(10, 6, 24, 0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `800 56px ${FONT}`;
      ctx.fillText('PAUSED', W / 2, H / 2 - 10);
      ctx.font = `600 22px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('P to resume · R to restart', W / 2, H / 2 + 34);
    }
    void bestLap;
  }

  function drawPlayerCar(state) {
    const player = state.player;
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 30 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 12 : 0;
    const carW = 300;
    const carH = 176;
    drawCar(
      ctx,
      W / 2 + player.steer * 26 + shakeX,
      H - 8 + shakeY,
      carW,
      carH,
      '#f97316',
      '#7c2d12',
      player.steer,
      player.braking,
      player.boosting,
    );
  }

  function button(x, y, w, h, label) {
    panel(x, y, w, h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    buttons.push({ x, y, w, h, label });
  }

  function drawTitle(state, bestLap) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(20, 8, 40, 0.25)');
    grad.addColorStop(0.55, 'rgba(20, 8, 40, 0.15)');
    grad.addColorStop(1, 'rgba(20, 8, 40, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText('— A RACE INTO THE SUNSET —', W / 2, 96);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 84px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.fillText('SUNSET', W / 2, 186);
    ctx.fillText('GRAND PRIX', W / 2, 272);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(`${LAPS} laps · ${state.rivals.length + 1} cars · brake early, boost late`, W / 2, 318);
    button(W / 2 - 150, 352, 300, 62, '▶  START RACE');
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · SPACE nitro', W / 2, 458);
    ctx.fillText('P pause · R restart · M mute · mouse works too', W / 2, 488);
    if (bestLap) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`Your best lap: ${formatTime(bestLap)}`, W / 2, 528);
    }
    ctx.fillStyle = 'rgba(255,247,237,0.75)';
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('An original game — built for make.fun', W / 2, H - 24);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(10, 6, 24, 0.6)';
    ctx.fillRect(0, 0, W, H);
    panel(W / 2 - 330, 84, 660, 520);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('RACE RESULTS', W / 2, 148);
    const winner = state.results && state.results[0];
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText(winner ? `Winner: ${winner.name} — ${formatTime(winner.time)}` : '', W / 2, 184);
    const rows = state.results || [];
    rows.forEach((row, i) => {
      const y = 214 + i * 38;
      const mine = row.isPlayer;
      if (mine) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.22)';
        ctx.fillRect(W / 2 - 310, y - 26, 620, 34);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = mine ? PALETTE.accent : PALETTE.text;
      ctx.font = `800 21px ${FONT}`;
      ctx.fillText(`${i + 1}`, W / 2 - 300, y);
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(W / 2 - 258, y - 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mine ? PALETTE.accent : PALETTE.text;
      ctx.fillText(row.name, W / 2 - 236, y);
      ctx.textAlign = 'right';
      const first = rows[0] ? rows[0].time : null;
      const gap = row.time !== null && row.time !== undefined && first !== null && first !== undefined && i > 0
        ? `+${(row.time - first).toFixed(3)}`
        : formatTime(row.time);
      ctx.fillText(i === 0 ? formatTime(row.time) : gap, W / 2 + 300, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('R to race again', W / 2, 566);
    button(W / 2 - 150, 496, 300, 52, 'RACE AGAIN');
  }

  /** Paint one frame. `screen` is one of the SCREEN_* constants. */
  function draw(state, screen, bestLap) {
    buttons = [];
    ctx.clearRect(0, 0, W, H);
    drawSky(state, screen);
    drawRoad(state);
    if (screen !== SCREEN_TITLE) drawPlayerCar(state);
    if (screen === SCREEN_TITLE) {
      // The grid waits on the start line behind the title.
      drawTitle(state, bestLap);
    } else if (screen === SCREEN_OVER) {
      drawResults(state);
    } else {
      drawHud(state, screen, bestLap);
    }
    return buttons;
  }

  return { draw, get buttons() { return buttons; } };
}
