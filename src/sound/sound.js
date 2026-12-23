// Game sound: one Web Audio graph for effects and background music.
//
//   master ─┬─ fx bus     (effects volume)
//           └─ music bus  (music volume) ── one gain per track, for crossfades
//
// Real audio files are optional. /sounds/manifest.json maps a sound name to a
// file in /public/sounds, e.g. { "correct": "correct.mp3", "music-lobby": "lobby.ogg" }.
// Anything not listed (or not loadable) is synthesized, so the game always has sound.
// Browsers only allow audio after a user gesture: nothing plays until the first
// tap, click or key press (see install()). Settings live in localStorage.
import { MUSIC, SYNTH } from './synth';

export const EFFECTS = [
  'click',
  'join',
  'tick',
  'tickHigh',
  'roundStart',
  'correct',
  'wrong',
  'streak',
  'fever',
  'boss',
  'timeUp',
  'reveal',
  'fanfare',
  'levelUp',
];
export const TRACKS = ['lobby', 'round'];

const STORAGE_KEY = 'rebus.sound';
export const DEFAULT_SETTINGS = { muted: false, music: 0.25, effects: 0.8, vibrate: true };

// Vibration patterns (ms) for some effects, where the phone supports it (Android;
// iPhones ignore navigator.vibrate). Off when muted or when the player turns it off.
export const HAPTICS = {
  correct: [30],
  wrong: [40, 60, 40],
  fever: [60, 40, 60, 40, 90],
  boss: [140],
  timeUp: [200],
  levelUp: [50, 50, 50],
};

function defaultVibrate() {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return null;
  return (pattern) => navigator.vibrate(pattern);
}
const MAX_EFFECTS = 4; // effects playing at once; more would turn into noise
const MIN_GAP_MS = 70; // the same effect again within this is dropped
const IMPORTANT = new Set(['correct', 'wrong', 'timeUp', 'fanfare', 'levelUp', 'roundStart', 'streak', 'fever', 'boss']);
const FADE_S = 1.2;

const clamp01 = (v, fallback) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : fallback);

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      muted: Boolean(saved.muted),
      music: clamp01(saved.music, DEFAULT_SETTINGS.music),
      effects: clamp01(saved.effects, DEFAULT_SETTINGS.effects),
      vibrate: saved.vibrate !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function audioContextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext ?? window.webkitAudioContext ?? null;
}

export function createSoundManager({
  AudioContextClass = audioContextClass(),
  fetchImpl = globalThis.fetch,
  base = '/sounds/',
  vibrateImpl = defaultVibrate(),
} = {}) {
  let settings = loadSettings();
  const listeners = new Set();

  let ctx = null;
  let master = null;
  let fxBus = null;
  let musicBus = null;
  let unlocked = false;
  let files = {}; // name -> AudioBuffer, once loaded
  let loading = null;

  let active = []; // end times (ctx seconds) of effects still sounding
  const lastPlayed = new Map();

  let wantedTrack = null; // what the screen asks for, even before unlock or while muted
  let current = null; // { name, gain, stop() }

  const notify = () => listeners.forEach((fn) => fn());
  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // storage disabled: the choice lasts for this visit
    }
  };

  function applyVolumes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(settings.muted ? 0 : 1, now, 0.05);
    fxBus.gain.setTargetAtTime(settings.effects, now, 0.05);
    musicBus.gain.setTargetAtTime(settings.music, now, 0.05);
  }

  function ensureContext() {
    if (ctx || !AudioContextClass) return ctx;
    try {
      ctx = new AudioContextClass();
    } catch {
      return null;
    }
    master = ctx.createGain();
    fxBus = ctx.createGain();
    musicBus = ctx.createGain();
    fxBus.connect(master);
    musicBus.connect(master);
    master.connect(ctx.destination);
    applyVolumes();
    return ctx;
  }

  async function loadFiles() {
    if (!fetchImpl) return;
    try {
      const res = await fetchImpl(`${base}manifest.json`);
      // A missing manifest comes back as the SPA's index.html: not JSON, so no files.
      const manifest = res.ok ? await res.json() : {};
      const entries = Object.entries(manifest ?? {}).filter(([, file]) => typeof file === 'string');
      await Promise.all(
        entries.map(async ([name, file]) => {
          try {
            const r = await fetchImpl(`${base}${file}`);
            if (!r.ok) return;
            files[name] = await ctx.decodeAudioData(await r.arrayBuffer());
          } catch {
            // unreadable file: the synthesized sound stands in
          }
        }),
      );
    } catch {
      files = {};
    }
    // A file for the current track replaces its synthesized loop.
    if (current && files[`music-${current.name}`] && !current.fromFile) startTrack(current.name, { restart: true });
  }

  /** Call from a user gesture. Safe to call often. */
  function unlock() {
    if (!ensureContext()) return;
    if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) ctx.resume?.();
    if (unlocked) return;
    unlocked = true;
    loading = loadFiles();
    syncMusic();
  }

  function buzz(name) {
    if (!vibrateImpl || !unlocked || settings.muted || !settings.vibrate || !HAPTICS[name]) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      vibrateImpl(HAPTICS[name]);
    } catch {
      // Some browsers throw when vibration is blocked: it's only a nicety.
    }
  }

  function play(name) {
    buzz(name);
    if (!unlocked || !ctx || settings.muted || settings.effects === 0) return false;
    if (ctx.state !== 'running' && ctx.state !== undefined) return false;
    const nowMs = ctx.currentTime * 1000;
    if (nowMs - (lastPlayed.get(name) ?? -Infinity) < MIN_GAP_MS) return false;
    const now = ctx.currentTime;
    active = active.filter((end) => end > now);
    if (active.length >= MAX_EFFECTS && !IMPORTANT.has(name)) return false;
    if (active.length >= MAX_EFFECTS + 2) return false;

    let duration;
    const buffer = files[name];
    if (buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(fxBus);
      src.start(now);
      duration = buffer.duration;
    } else if (SYNTH[name]) {
      duration = SYNTH[name](ctx, fxBus, now);
    } else {
      return false;
    }
    lastPlayed.set(name, nowMs);
    active.push(now + duration);
    return true;
  }

  function startTrack(name, { restart = false } = {}) {
    if (!ctx) return;
    if (current?.name === name && !restart) return;
    const now = ctx.currentTime;
    if (current) {
      const old = current;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setValueAtTime(old.gain.gain.value, now);
      old.gain.gain.linearRampToValueAtTime(0, now + FADE_S);
      setTimeout(() => old.stop(), FADE_S * 1000 + 100);
      current = null;
    }
    if (!name) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + FADE_S);
    gain.connect(musicBus);
    const buffer = files[`music-${name}`];
    let stop;
    if (buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(gain);
      src.start(now);
      stop = () => {
        try {
          src.stop();
        } catch {
          // already stopped
        }
        gain.disconnect();
      };
    } else {
      const loop = MUSIC[name](ctx, gain);
      stop = () => {
        loop.stop();
        gain.disconnect();
      };
    }
    current = { name, gain, stop, fromFile: Boolean(buffer) };
  }

  // Music plays only when unlocked, unmuted and audible; otherwise nothing is scheduled.
  function syncMusic() {
    if (!unlocked || !ctx) return;
    const audible = !settings.muted && settings.music > 0;
    startTrack(audible ? wantedTrack : null);
  }

  /** The background track for the screen on show: 'lobby', 'round' or null. */
  function setMusic(name) {
    wantedTrack = TRACKS.includes(name) ? name : null;
    syncMusic();
  }

  function update(patch) {
    settings = { ...settings, ...patch };
    save();
    applyVolumes();
    syncMusic();
    notify();
  }

  function onVisibility() {
    if (!ctx || !unlocked) return;
    if (document.hidden) ctx.suspend?.();
    else ctx.resume?.();
  }

  let installed = false;
  /** Unlocks on the first gesture, adds the button click sound, and pauses audio in hidden tabs. */
  function install(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc || installed) return () => {};
    installed = true;
    const gesture = () => unlock();
    const onClick = (e) => {
      const button = e.target?.closest?.('.btn, .icon-btn, .topbar__btn');
      if (button && !button.disabled) play('click');
    };
    doc.addEventListener('pointerdown', gesture, true);
    doc.addEventListener('keydown', gesture, true);
    doc.addEventListener('click', onClick, true);
    doc.addEventListener('visibilitychange', onVisibility);
    return () => {
      installed = false;
      doc.removeEventListener('pointerdown', gesture, true);
      doc.removeEventListener('keydown', gesture, true);
      doc.removeEventListener('click', onClick, true);
      doc.removeEventListener('visibilitychange', onVisibility);
    };
  }

  return {
    play,
    setMusic,
    unlock,
    install,
    getSettings: () => settings,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setMuted: (muted) => update({ muted: Boolean(muted) }),
    toggleMuted: () => update({ muted: !settings.muted }),
    setMusicVolume: (v) => update({ music: clamp01(v, settings.music) }),
    setEffectsVolume: (v) => update({ effects: clamp01(v, settings.effects) }),
    setVibrate: (on) => update({ vibrate: Boolean(on) }),
    canVibrate: Boolean(vibrateImpl),
    // For tests and diagnostics.
    debug: () => ({ unlocked, track: current?.name ?? null, wantedTrack, active: active.length, loading }),
  };
}

/** The app's one sound manager. */
export const sound = createSoundManager();
