// Synthesized stand-ins for every sound, so the game has audio without any files.
// Each effect schedules its notes on `out` at time `t` and returns its length (s).
// Each music loop is a small step sequencer; it schedules ahead on the audio clock,
// so it pauses by itself while the AudioContext is suspended (hidden tab).

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function tone(ctx, out, { freq, at, dur, type = 'sine', gain = 0.3, attack = 0.005, endFreq = null }) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env);
  env.connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.03);
}

const noiseBuffers = new WeakMap();
function noiseBuffer(ctx) {
  if (!noiseBuffers.has(ctx)) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return noiseBuffers.get(ctx);
}

function noise(ctx, out, { at, dur, gain = 0.2, freq = 3000, endFreq = null, filter = 'bandpass' }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const bq = ctx.createBiquadFilter();
  bq.type = filter;
  bq.frequency.setValueAtTime(freq, at);
  if (endFreq) bq.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(bq);
  bq.connect(env);
  env.connect(out);
  src.start(at);
  src.stop(at + dur + 0.03);
}

const arpeggio = (ctx, out, t, notes, { step = 0.07, dur = 0.25, type = 'triangle', gain = 0.22 } = {}) => {
  notes.forEach((n, i) => tone(ctx, out, { freq: hz(n), at: t + i * step, dur, type, gain }));
  return notes.length * step + dur;
};

export const SYNTH = {
  click: (ctx, out, t) => {
    tone(ctx, out, { freq: 1100, endFreq: 700, at: t, dur: 0.05, type: 'triangle', gain: 0.12 });
    return 0.06;
  },
  join: (ctx, out, t) => {
    tone(ctx, out, { freq: hz(76), at: t, dur: 0.1, gain: 0.2 });
    tone(ctx, out, { freq: hz(83), at: t + 0.08, dur: 0.16, gain: 0.2 });
    return 0.26;
  },
  tick: (ctx, out, t) => {
    tone(ctx, out, { freq: 880, at: t, dur: 0.06, type: 'square', gain: 0.07 });
    return 0.07;
  },
  tickHigh: (ctx, out, t) => {
    tone(ctx, out, { freq: 1320, at: t, dur: 0.08, type: 'square', gain: 0.09 });
    return 0.09;
  },
  roundStart: (ctx, out, t) => arpeggio(ctx, out, t, [72, 76, 79, 84], { step: 0.08, dur: 0.3 }),
  correct: (ctx, out, t) => {
    tone(ctx, out, { freq: hz(76), at: t, dur: 0.35, gain: 0.25 });
    tone(ctx, out, { freq: hz(83), at: t + 0.1, dur: 0.5, gain: 0.25 });
    tone(ctx, out, { freq: hz(88), at: t + 0.1, dur: 0.5, type: 'triangle', gain: 0.08 });
    return 0.62;
  },
  wrong: (ctx, out, t) => {
    tone(ctx, out, { freq: 190, endFreq: 120, at: t, dur: 0.28, type: 'sawtooth', gain: 0.09 });
    tone(ctx, out, { freq: 160, endFreq: 100, at: t + 0.12, dur: 0.25, type: 'square', gain: 0.05 });
    return 0.4;
  },
  // Fever starts: a rising whoosh under a fast climb.
  fever: (ctx, out, t) => {
    noise(ctx, out, { at: t, dur: 0.45, gain: 0.08, freq: 600, endFreq: 5000, filter: 'bandpass' });
    const end = arpeggio(ctx, out, t + 0.05, [72, 79, 84, 88, 91], { step: 0.05, dur: 0.18, type: 'square', gain: 0.07 });
    return Math.max(end, 0.5);
  },
  // A boss round: two low, heavy hits and a rising note.
  boss: (ctx, out, t) => {
    tone(ctx, out, { freq: hz(43), at: t, dur: 0.3, type: 'sawtooth', gain: 0.18 });
    tone(ctx, out, { freq: hz(43), at: t + 0.22, dur: 0.3, type: 'sawtooth', gain: 0.18 });
    tone(ctx, out, { freq: hz(55), endFreq: hz(67), at: t + 0.45, dur: 0.4, type: 'triangle', gain: 0.2 });
    return 0.9;
  },
  streak: (ctx, out, t) => {
    const end = arpeggio(ctx, out, t, [79, 83, 86, 91], { step: 0.06, dur: 0.2, type: 'sine', gain: 0.2 });
    noise(ctx, out, { at: t + 0.2, dur: 0.3, gain: 0.05, freq: 7000, filter: 'highpass' });
    return Math.max(end, 0.5);
  },
  timeUp: (ctx, out, t) => {
    tone(ctx, out, { freq: hz(72), at: t, dur: 0.22, type: 'square', gain: 0.09 });
    tone(ctx, out, { freq: hz(67), at: t + 0.22, dur: 0.4, type: 'square', gain: 0.09 });
    return 0.65;
  },
  reveal: (ctx, out, t) => {
    noise(ctx, out, { at: t, dur: 0.35, gain: 0.12, freq: 400, endFreq: 4000 });
    tone(ctx, out, { freq: hz(84), at: t + 0.3, dur: 0.3, gain: 0.12 });
    return 0.62;
  },
  fanfare: (ctx, out, t) => {
    const notes = [
      [67, 0, 0.16],
      [72, 0.16, 0.16],
      [76, 0.32, 0.16],
      [79, 0.48, 0.5],
      [76, 1.0, 0.14],
      [79, 1.14, 0.9],
    ];
    for (const [n, at, dur] of notes) {
      tone(ctx, out, { freq: hz(n), at: t + at, dur, type: 'sawtooth', gain: 0.07, attack: 0.02 });
      tone(ctx, out, { freq: hz(n), at: t + at, dur, type: 'triangle', gain: 0.14, attack: 0.02 });
    }
    noise(ctx, out, { at: t + 1.14, dur: 0.8, gain: 0.04, freq: 8000, filter: 'highpass' });
    return 2.1;
  },
  levelUp: (ctx, out, t) => {
    const end = arpeggio(ctx, out, t, [72, 76, 79, 84, 88, 91], { step: 0.07, dur: 0.35, type: 'sine', gain: 0.18 });
    noise(ctx, out, { at: t + 0.3, dur: 0.6, gain: 0.05, freq: 9000, filter: 'highpass' });
    return Math.max(end, 0.9);
  },
};

// ---------- Music loops ----------

function sequencer(ctx, { bpm, steps, play }) {
  const stepLen = 60 / bpm / 2; // eighth notes
  let next = ctx.currentTime + 0.1;
  let i = 0;
  const id = setInterval(() => {
    // Catch up after a pause instead of firing a burst of missed notes.
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.3) {
      play(i, next, stepLen);
      next += stepLen;
      i = (i + 1) % steps;
    }
  }, 60);
  return { stop: () => clearInterval(id) };
}

// Chords as MIDI notes (root position, around middle C).
const C = [60, 64, 67];
const Am = [57, 60, 64];
const F = [53, 57, 60];
const G = [55, 59, 62];

export const MUSIC = {
  // Soft and slow: a warm pad with a gentle plucked arpeggio.
  lobby: (ctx, out) => {
    const chords = [C, Am, F, G];
    return sequencer(ctx, {
      bpm: 84,
      steps: chords.length * 8,
      play: (i, at, len) => {
        const chord = chords[Math.floor(i / 8)];
        const beat = i % 8;
        if (beat === 0) {
          for (const n of chord) tone(ctx, out, { freq: hz(n), at, dur: len * 8, gain: 0.05, attack: 0.5 });
          tone(ctx, out, { freq: hz(chord[0] - 12), at, dur: len * 4, gain: 0.06, attack: 0.05 });
        }
        if (beat % 2 === 0) {
          const n = chord[(beat / 2) % 3] + 12;
          tone(ctx, out, { freq: hz(n), at, dur: len * 1.8, type: 'triangle', gain: 0.045 });
        }
      },
    });
  },
  // Faster and busier for rounds: bass, light drums and a quick arpeggio.
  round: (ctx, out) => {
    const chords = [Am, F, C, G];
    return sequencer(ctx, {
      bpm: 132,
      steps: chords.length * 8,
      play: (i, at, len) => {
        const chord = chords[Math.floor(i / 8)];
        const beat = i % 8;
        tone(ctx, out, { freq: hz(chord[0] - (beat % 2 ? 12 : 24)), at, dur: len * 0.9, type: 'triangle', gain: 0.08 });
        if (beat % 2 === 0) tone(ctx, out, { freq: 120, endFreq: 45, at, dur: 0.18, gain: 0.12 });
        else noise(ctx, out, { at, dur: 0.05, gain: 0.025, freq: 8000, filter: 'highpass' });
        const n = chord[beat % 3] + 12 + (beat >= 6 ? 12 : 0);
        tone(ctx, out, { freq: hz(n), at, dur: len * 0.8, type: 'sine', gain: 0.035 });
      },
    });
  },
};
