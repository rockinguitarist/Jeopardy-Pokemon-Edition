// Small synthesized sound effects, so the game needs no audio files.
// The audio context is created on first use, which always follows a click.

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(value: boolean) {
  enabled = value;
}

function context(): AudioContext | null {
  if (!enabled) return null;
  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Tone {
  freq: number;
  at?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  /** Glide to this frequency over the note. */
  to?: number;
}

function play(tones: Tone[]) {
  const c = context();
  if (!c) return;
  const now = c.currentTime;
  for (const t of tones) {
    const start = now + (t.at ?? 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = t.type ?? 'sine';
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, start + t.dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(t.vol ?? 0.15, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + t.dur);
    osc.connect(gain).connect(c.destination);
    osc.start(start);
    osc.stop(start + t.dur + 0.05);
  }
}

export const sounds = {
  correct: () =>
    play([
      { freq: 523, dur: 0.15 },
      { freq: 659, at: 0.1, dur: 0.15 },
      { freq: 784, at: 0.2, dur: 0.3 },
    ]),
  wrong: () =>
    play([
      { freq: 180, dur: 0.35, type: 'sawtooth', vol: 0.12, to: 90 },
      { freq: 135, at: 0.05, dur: 0.35, type: 'square', vol: 0.06, to: 70 },
    ]),
  pass: () => play([{ freq: 400, dur: 0.25, to: 280, vol: 0.1 }]),
  dailyDouble: () =>
    play([
      { freq: 330, dur: 0.12, type: 'triangle' },
      { freq: 440, at: 0.1, dur: 0.12, type: 'triangle' },
      { freq: 554, at: 0.2, dur: 0.12, type: 'triangle' },
      { freq: 880, at: 0.3, dur: 0.5, type: 'triangle', to: 1100 },
    ]),
  roundStart: () =>
    play([
      { freq: 392, dur: 0.18, type: 'triangle' },
      { freq: 523, at: 0.16, dur: 0.18, type: 'triangle' },
      { freq: 659, at: 0.32, dur: 0.35, type: 'triangle' },
    ]),
  tick: () => play([{ freq: 900, dur: 0.05, type: 'square', vol: 0.05 }]),
  win: () =>
    play([
      ...[523, 659, 784, 1047].map((freq, i): Tone => ({ freq, at: i * 0.14, dur: 0.3, type: 'triangle' })),
      { freq: 1047, at: 0.6, dur: 0.6, type: 'triangle' },
    ]),
};
