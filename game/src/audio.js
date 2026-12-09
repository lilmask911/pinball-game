// Sounds, synthesized with WebAudio so the game needs no audio files.
// Everything is a short oscillator blip; the bumper is a springy "boing".
export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    flipper() {
      tone(220, 0.06, 'square', 0.35, 180);
    },
    bumper() {
      tone(520, 0.16, 'sine', 0.7, 140);
      tone(1040, 0.08, 'triangle', 0.3, 900);
    },
    sling() {
      tone(180, 0.09, 'sawtooth', 0.4, 320);
    },
    lane() {
      tone(880, 0.1, 'sine', 0.45, 1320);
    },
    ramp() {
      tone(660, 0.22, 'sine', 0.5, 1320);
      tone(990, 0.18, 'sine', 0.3, 1760);
    },
    target() {
      tone(740, 0.08, 'square', 0.4, 740);
    },
    launch() {
      tone(160, 0.3, 'sawtooth', 0.4, 720);
    },
    drain() {
      tone(320, 0.5, 'sawtooth', 0.4, 70);
    },
    bonus() {
      tone(523, 0.12, 'sine', 0.5);
      setTimeout(() => tone(659, 0.12, 'sine', 0.5), 90);
      setTimeout(() => tone(784, 0.2, 'sine', 0.5), 180);
    },
    gameOver() {
      tone(392, 0.25, 'triangle', 0.5, 370);
      setTimeout(() => tone(311, 0.25, 'triangle', 0.5, 294), 200);
      setTimeout(() => tone(233, 0.5, 'triangle', 0.5, 220), 400);
    },
  };
}
