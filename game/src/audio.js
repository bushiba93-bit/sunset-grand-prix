// Sound, synthesized live with WebAudio: no audio files, nothing to load.
// An engine hum that rises with speed, a skid when the car slides, beeps for
// the start lights and a little fanfare at the finish.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      engineOsc = ctx.createOscillator();
      engineOsc2 = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc2.type = 'square';
      engineOsc.frequency.value = 60;
      engineOsc2.frequency.value = 90;
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(frequency, seconds, when = 0, type = 'sine', volume = 0.2) {
    if (!ctx || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, ctx.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + when);
      osc.stop(ctx.currentTime + when + seconds + 0.05);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    /** Call from a user gesture so the browser lets audio start. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Engine note follows speed share (0..1) and whether nitro is on. */
    engine(speedShare, boosting, racing) {
      if (!ctx || muted) return;
      try {
        const target = racing ? 0.045 + speedShare * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
        const base = 55 + speedShare * 165 + (boosting ? 40 : 0);
        engineOsc.frequency.setTargetAtTime(base, ctx.currentTime, 0.08);
        engineOsc2.frequency.setTargetAtTime(base * 1.5, ctx.currentTime, 0.08);
      } catch {
        // Ignore.
      }
    },
    countBeep(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'square', 0.16);
    },
    lapBeep() {
      if (!ensure()) return;
      beep(660, 0.12, 0, 'sine', 0.18);
      beep(990, 0.2, 0.12, 'sine', 0.18);
    },
    finishJingle() {
      if (!ensure()) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((note, index) => beep(note, 0.22, index * 0.16, 'triangle', 0.2));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
