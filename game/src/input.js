// Input: keyboard and mouse, read every frame as one small state.
// Arrow keys or WASD drive; Space is nitro; Enter starts; P pauses;
// R restarts; M mutes. Clicks land on the canvas buttons the renderer draws.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'nitro',
  Enter: 'confirm',
  KeyP: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas, onAction) {
  const held = new Set();
  const pressed = new Set();

  function onKeyDown(event) {
    const action = KEYMAP[event.code];
    if (!action) return;
    event.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
    if (action === 'confirm' || action === 'pause' || action === 'restart' || action === 'mute') {
      onAction(action);
    }
  }

  function onKeyUp(event) {
    const action = KEYMAP[event.code];
    if (action) held.delete(action);
  }

  function onBlur() {
    held.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    /** Driving state for this frame: steer -1..1, throttle/brake/nitro booleans. */
    read() {
      const steer = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      return {
        steer,
        throttle: held.has('up'),
        brake: held.has('down'),
        nitro: held.has('nitro'),
      };
    },
    /** True once for a key pressed since the last frame (not held). */
    wasPressed(action) {
      return pressed.has(action);
    },
    /** Mouse position in canvas pixels, for button hover and clicks. */
    mouse: { x: -1, y: -1, clicked: false },
    /** Clear the per-frame pressed set; call once a frame. */
    endFrame() {
      pressed.clear();
      this.mouse.clicked = false;
    },
    attachMouse() {
      canvas.addEventListener('mousemove', (event) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
        this.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
      });
      canvas.addEventListener('click', (event) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
        this.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
        this.mouse.clicked = true;
      });
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
