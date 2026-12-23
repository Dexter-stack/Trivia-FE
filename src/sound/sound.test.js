import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSoundManager, DEFAULT_SETTINGS } from './sound';

// A minimal Web Audio stand-in that records what was started.
function fakeAudio() {
  const log = { oscillators: 0, sources: 0, buffersPlayed: [], suspended: 0, resumed: 0 };
  const param = () => ({
    value: 1,
    setValueAtTime() {},
    setTargetAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    cancelScheduledValues() {},
  });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });
  class FakeContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.sampleRate = 8000;
      this.destination = {};
    }
    createGain() {
      return node({ gain: param() });
    }
    createOscillator() {
      return node({ frequency: param(), start: () => (log.oscillators += 1), stop() {} });
    }
    createBufferSource() {
      const src = node({
        start: () => {
          log.sources += 1;
          if (src.buffer?.name) log.buffersPlayed.push(src.buffer.name);
        },
        stop() {},
      });
      return src;
    }
    createBiquadFilter() {
      return node({ frequency: param() });
    }
    createBuffer(_ch, length) {
      return { getChannelData: () => new Float32Array(length) };
    }
    async decodeAudioData(bytes) {
      return { name: new TextDecoder().decode(bytes), duration: 0.3 };
    }
    suspend() {
      log.suspended += 1;
      this.state = 'suspended';
    }
    resume() {
      log.resumed += 1;
      this.state = 'running';
    }
  }
  return { FakeContext, log };
}

const noFiles = async () => ({ ok: false, json: async () => ({}) });

let audio;
beforeEach(() => {
  vi.useFakeTimers();
  audio = fakeAudio();
});
afterEach(() => vi.useRealTimers());

const make = (opts = {}) => createSoundManager({ AudioContextClass: audio.FakeContext, fetchImpl: noFiles, ...opts });

describe('sound settings', () => {
  it('starts with music low, and saves every change', () => {
    const s = make();
    expect(s.getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.music).toBeLessThan(0.5);

    s.toggleMuted();
    s.setMusicVolume(0.6);
    s.setEffectsVolume(1.7); // clamped
    s.setVibrate(false);
    expect(JSON.parse(localStorage.getItem('rebus.sound'))).toEqual({ muted: true, music: 0.6, effects: 1, vibrate: false });
    expect(make().getSettings()).toEqual({ muted: true, music: 0.6, effects: 1, vibrate: false });
  });

  it('tells subscribers', () => {
    const s = make();
    const fn = vi.fn();
    s.subscribe(fn);
    s.setMuted(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('vibration', () => {
  it('buzzes for key effects once unlocked, unless muted or turned off', () => {
    const vibrateImpl = vi.fn();
    const s = make({ vibrateImpl });
    expect(s.canVibrate).toBe(true);
    s.play('correct');
    expect(vibrateImpl).not.toHaveBeenCalled(); // before the first gesture

    s.unlock();
    s.play('correct');
    s.play('click'); // no pattern for taps
    expect(vibrateImpl.mock.calls).toEqual([[[30]]]);

    s.setEffectsVolume(0); // effects off still buzzes: vibration has its own switch
    vi.advanceTimersByTime(100);
    s.play('fever');
    expect(vibrateImpl).toHaveBeenCalledTimes(2);

    s.setVibrate(false);
    s.play('boss');
    s.setVibrate(true);
    s.setMuted(true);
    s.play('timeUp');
    expect(vibrateImpl).toHaveBeenCalledTimes(2);
  });

  it('is unavailable without navigator.vibrate (iPhone)', () => {
    const s = make({ vibrateImpl: null });
    s.unlock();
    expect(s.canVibrate).toBe(false);
    expect(() => s.play('correct')).not.toThrow();
  });
});

describe('effects', () => {
  it('stay silent until a gesture unlocks audio, and while muted', () => {
    const s = make();
    expect(s.play('correct')).toBe(false);
    s.unlock();
    expect(s.play('correct')).toBe(true);
    expect(audio.log.oscillators).toBeGreaterThan(0);
    s.setMuted(true);
    expect(s.play('wrong')).toBe(false);
  });

  it('never pile up: the same sound is throttled and at most 4 play at once', () => {
    const s = make();
    s.unlock();
    expect(s.play('click')).toBe(true);
    expect(s.play('click')).toBe(false); // same instant
    expect(['tick', 'join', 'reveal'].map((n) => s.play(n))).toEqual([true, true, true]);
    expect(s.play('tickHigh')).toBe(false); // a 5th minor sound is dropped
    expect(s.play('correct')).toBe(true); // an important one still gets through
    expect(s.debug().active).toBe(5);
  });

  it('uses a sound file listed in /sounds/manifest.json, and synthesizes the rest', async () => {
    const fetchImpl = vi.fn(async (url) => {
      if (url === '/sounds/manifest.json') return { ok: true, json: async () => ({ correct: 'correct.mp3' }) };
      if (url === '/sounds/correct.mp3') return { ok: true, arrayBuffer: async () => new TextEncoder().encode('correct.mp3').buffer };
      return { ok: false };
    });
    const s = make({ fetchImpl });
    s.unlock();
    await s.debug().loading;
    s.play('correct');
    expect(audio.log.buffersPlayed).toEqual(['correct.mp3']);
    const before = audio.log.oscillators;
    s.play('wrong');
    expect(audio.log.oscillators).toBeGreaterThan(before);
  });

  it('a missing manifest (the SPA answers with HTML) just means synthesized sound', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => JSON.parse('<!doctype html>') }));
    const s = make({ fetchImpl });
    s.unlock();
    await s.debug().loading;
    expect(s.play('correct')).toBe(true);
  });
});

describe('music', () => {
  it('waits for the unlock, crossfades between tracks and stops while muted', () => {
    const s = make();
    s.setMusic('lobby');
    expect(s.debug().track).toBeNull();
    s.unlock();
    expect(s.debug().track).toBe('lobby');
    vi.advanceTimersByTime(500);
    expect(audio.log.oscillators).toBeGreaterThan(0); // the loop is playing

    s.setMusic('round');
    expect(s.debug().track).toBe('round');
    s.setMuted(true);
    expect(s.debug().track).toBeNull();
    s.setMuted(false);
    expect(s.debug().track).toBe('round');
    s.setMusicVolume(0);
    expect(s.debug().track).toBeNull();
    s.setMusicVolume(0.3);
    s.setMusic(null);
    expect(s.debug().track).toBeNull();
  });
});

describe('install', () => {
  it('unlocks on the first gesture, clicks on buttons, and pauses while the tab is hidden', () => {
    const s = make();
    const remove = s.install(document);
    s.setMusic('lobby');
    document.body.innerHTML = '<button class="btn">Go</button><button class="btn" disabled>No</button>';
    const [go, off] = document.querySelectorAll('button');

    go.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(s.debug().unlocked).toBe(true);
    const before = audio.log.oscillators;
    go.click();
    expect(audio.log.oscillators).toBeGreaterThan(before); // the button click sound
    const afterGo = audio.log.oscillators;
    off.click(); // disabled: no sound (and no timers ran, so the music added nothing)
    expect(audio.log.oscillators).toBe(afterGo);

    let hidden = true;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audio.log.suspended).toBe(1);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(audio.log.resumed).toBeGreaterThan(0);

    remove();
    delete document.hidden;
  });
});
