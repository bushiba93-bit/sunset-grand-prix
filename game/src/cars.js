// The cars: who races, and how a car is drawn.
// Every car is one vector drawing — a rear three-quarter view with a roof,
// rear window, spoiler, wheels and tail lights — tinted per driver, so the
// field is told apart by silhouette and colour, never by borrowed art.
import { PLAYER_CAR, RIVALS } from './config.js';

/** The full grid: the player first, then the seven rivals. */
export function makeGrid() {
  const cars = [
    { name: PLAYER_CAR.name, color: PLAYER_CAR.color, dark: PLAYER_CAR.dark, isPlayer: true },
  ];
  for (const rival of RIVALS) {
    cars.push({ name: rival.name, color: rival.color, dark: rival.dark, isPlayer: false, top: rival.top });
  }
  return cars;
}

/**
 * Draw one car on `ctx`, centred at (x, y), `w` wide and `h` tall.
 * `tilt` leans the body into a turn (-1..1), `braking` lights the tail lights,
 * `nitro` draws the boost flame.
 */
export function drawCar(ctx, x, y, w, h, color, dark, tilt, braking, nitro) {
  const lean = tilt * w * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 + Math.abs(tilt) * 0.04, 1);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(lean * 0.5, h * 0.02, w * 0.52, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#141414';
  const wheelW = w * 0.11;
  const wheelH = h * 0.2;
  ctx.fillRect(-w * 0.48, -h * 0.18, wheelW, wheelH);
  ctx.fillRect(w * 0.37, -h * 0.18, wheelW, wheelH);
  ctx.fillRect(-w * 0.48, -h * 0.02, wheelW, wheelH * 0.8);
  ctx.fillRect(w * 0.37, -h * 0.02, wheelW, wheelH * 0.8);
  // Body: a trapezoid wider at the bottom, leaning into the turn.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42 + lean, -h * 0.52);
  ctx.lineTo(w * 0.42 + lean, -h * 0.52);
  ctx.lineTo(w * 0.5, -h * 0.08);
  ctx.lineTo(w * 0.48, h * 0.12);
  ctx.lineTo(-w * 0.48, h * 0.12);
  ctx.lineTo(-w * 0.5, -h * 0.08);
  ctx.closePath();
  ctx.fill();
  // Roof and rear window.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3 + lean, -h * 0.5);
  ctx.lineTo(w * 0.3 + lean, -h * 0.5);
  ctx.lineTo(w * 0.26 + lean, -h * 0.2);
  ctx.lineTo(-w * 0.26 + lean, -h * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.85)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.26 + lean, -h * 0.46);
  ctx.lineTo(w * 0.26 + lean, -h * 0.46);
  ctx.lineTo(w * 0.23 + lean, -h * 0.24);
  ctx.lineTo(-w * 0.23 + lean, -h * 0.24);
  ctx.closePath();
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = dark;
  ctx.fillRect(-w * 0.44 + lean, -h * 0.62, w * 0.88, h * 0.07);
  ctx.fillRect(-w * 0.4 + lean, -h * 0.56, w * 0.05, h * 0.08);
  ctx.fillRect(w * 0.35 + lean, -h * 0.56, w * 0.05, h * 0.08);
  // Tail lights: glow when braking.
  ctx.fillStyle = braking ? '#ff2d2d' : '#b91c1c';
  if (braking) {
    ctx.shadowColor = '#ff2d2d';
    ctx.shadowBlur = w * 0.12;
  }
  ctx.fillRect(-w * 0.4 + lean, -h * 0.05, w * 0.24, h * 0.07);
  ctx.fillRect(w * 0.16 + lean, -h * 0.05, w * 0.24, h * 0.07);
  ctx.shadowBlur = 0;
  // Exhausts and nitro flame.
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(-w * 0.14, h * 0.08, w * 0.08, h * 0.05);
  ctx.fillRect(w * 0.06, h * 0.08, w * 0.08, h * 0.05);
  if (nitro) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, h * 0.12);
    ctx.lineTo(0, h * 0.12 + h * 0.45);
    ctx.lineTo(w * 0.1, h * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-w * 0.05, h * 0.12);
    ctx.lineTo(0, h * 0.12 + h * 0.28);
    ctx.lineTo(w * 0.05, h * 0.12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
