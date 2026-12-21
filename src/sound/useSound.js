import { useEffect, useRef, useSyncExternalStore } from 'react';
import { sound } from './sound';

/** { muted, music, effects } (volumes 0..1), live. */
export function useSoundSettings() {
  return useSyncExternalStore(sound.subscribe, sound.getSettings, sound.getSettings);
}

/** Plays a background track while the calling screen shows it ('lobby', 'round' or null). */
export function useMusic(track) {
  useEffect(() => {
    sound.setMusic(track);
    return () => sound.setMusic(null);
  }, [track]);
}

/** A tick each second of the last 5, higher for the last 3. */
export function useCountdownTicks(seconds, active = true) {
  useEffect(() => {
    if (!active || seconds <= 0 || seconds > 5) return;
    sound.play(seconds <= 3 ? 'tickHigh' : 'tick');
  }, [seconds, active]);
}

/** The correct or wrong sound when an answer check comes back (game status from useGame). */
export function useAnswerSounds(status) {
  const previous = useRef(status);
  useEffect(() => {
    if (status !== previous.current) {
      if (status === 'correct') sound.play('correct');
      else if (status === 'wrong') sound.play('wrong');
    }
    previous.current = status;
  }, [status]);
}

/** Plays `name` once after `delayMs` while `when` is true (e.g. in step with an animation). */
export function useSoundCue(name, when = true, delayMs = 0) {
  useEffect(() => {
    if (!when) return undefined;
    const id = setTimeout(() => sound.play(name), delayMs);
    return () => clearTimeout(id);
  }, [name, when, delayMs]);
}
