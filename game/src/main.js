// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and results.
//
// ?seed=N fixes the track and the traffic. ?shot=start|play|battle|end
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
void createRandom;

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, onAction);
  input.attachMouse();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownSecond = -1;

  function announce(message) {
    status.textContent = message;
  }

  function onAction(action) {
    audio.unlock();
    if (action === 'confirm') {
      if (screen === SCREEN_TITLE) startRace();
      else if (screen === SCREEN_OVER) startRace();
    } else if (action === 'pause') {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (action === 'restart') {
      if (screen !== SCREEN_TITLE) startRace();
    } else if (action === 'mute') {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
  }

  function startRace() {
    world.startRace();
    screen = SCREEN_PLAY;
    lastCountdownSecond = -1;
    announce('Lights out in 3, 2, 1…');
  }

  function clickButton() {
    const mouse = input.mouse;
    if (!mouse.clicked) return;
    for (const button of renderer.buttons) {
      if (mouse.x >= button.x && mouse.x <= button.x + button.w && mouse.y >= button.y && mouse.y <= button.y + button.h) {
        audio.unlock();
        if (button.label.includes('START RACE')) startRace();
        else if (button.label.includes('RACE AGAIN')) startRace();
        return;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    clickButton();
    const driving = input.read();

    if (screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      const phase = world.state.phase;
      if (phase === 'countdown' || phase === 'race' || phase === 'done') {
        if (phase === 'countdown') {
          const second = Math.ceil(world.state.countdown);
          if (second !== lastCountdownSecond && second >= 1 && second <= 3) {
            audio.countBeep(false);
            lastCountdownSecond = second;
          }
        }
        accumulator += elapsed;
        let guard = 0;
        while (accumulator >= STEP && guard < 8) {
          const event = world.step(driving, STEP);
          if (event === 'lap') audio.lapBeep();
          if (event === 'finish') {
            audio.finishJingle();
            if (world.state.player.bestLap && (!best || world.state.player.bestLap < best)) {
              best = world.state.player.bestLap;
              saveBest(best);
            }
          }
          accumulator -= STEP;
          guard += 1;
        }
        if (accumulator >= STEP) accumulator = 0;
        audio.engine(world.state.player.speed / PLAYER.maxSpeed, world.state.player.boosting, world.state.phase === 'race');
        if (world.state.phase === 'results') screen = SCREEN_OVER;
      }
    }
    renderer.draw(world.state, screen, best);
    input.endFrame();
  }

  announce('Sunset Grand Prix. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
