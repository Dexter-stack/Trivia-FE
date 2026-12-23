import { useEffect, useRef } from 'react';
import { sound } from './sound';
import { useMusic } from './useSound';

const STREAK_MILESTONES = new Set([3, 5, 10]);
const isMilestone = (n) => STREAK_MILESTONES.has(n) || (n > 10 && n % 5 === 0);

const after = (ms, name, then = null) =>
  setTimeout(() => {
    sound.play(name);
    then?.();
  }, ms);

/**
 * Sound for a multiplayer room, driven by its state (roomReducer):
 * music by phase, a pop when a player joins the lobby, the round-start jingle,
 * the scoreboard reveal, streak milestones (this player's consecutive solved
 * rounds), fever starting or heating up, boss rounds and the podium fanfare. Answer, tick and time-up sounds live in the round view.
 */
export function useRoomSounds(state, meId) {
  const { phase, room, round, intermission } = state;
  useMusic(phase === 'round' ? 'round' : phase === 'lobby' || phase === 'between' ? 'lobby' : null);

  const seen = useRef({
    players: null,
    round: null,
    waited: false,
    counted: null,
    revealed: null,
    milestone: false,
    heatedUp: false,
    multiplier: 1,
    finished: false,
    streak: 0,
  });
  const myFever = state.fevers?.[String(meId)] ?? null;

  const playerCount = room?.players.length ?? 0;
  useEffect(() => {
    const s = seen.current;
    if (phase === 'lobby' && s.players != null && playerCount > s.players) sound.play('join');
    s.players = phase === 'lobby' ? playerCount : null;
  }, [phase, playerCount]);

  const roundNumber = round?.number ?? null;
  const isBoss = Boolean(round?.isBoss);
  useEffect(() => {
    const s = seen.current;
    if (phase === 'round' && roundNumber != null && roundNumber !== s.round) {
      // Only for a round that starts on screen, not when a reload lands mid-round.
      if (s.round != null || s.waited) sound.play(isBoss ? 'boss' : 'roundStart');
      s.round = roundNumber;
    } else if (['lobby', 'between'].includes(phase)) {
      s.waited = true;
    }
  }, [phase, roundNumber, isBoss]);

  // Effects may run twice (StrictMode) or re-run on a resync: count the streak once per
  // round, and mark a cue done only when its sound has played.
  useEffect(() => {
    const s = seen.current;
    if (phase !== 'between' || !intermission) return undefined;
    if (intermission.round !== s.counted) {
      s.counted = intermission.round;
      const mine = intermission.results.find((r) => r.userId === meId);
      s.streak = mine?.correct ? s.streak + 1 : 0;
      s.milestone = Boolean(mine?.correct) && isMilestone(s.streak);
      // Fever starts or gets hotter (the server's multiplier went up).
      const multiplier = myFever?.multiplier ?? 1;
      s.heatedUp = multiplier > 1 && multiplier > s.multiplier;
      s.multiplier = multiplier;
    }
    if (s.revealed === intermission.round) return undefined;
    const done = () => {
      s.revealed = intermission.round;
    };
    const cue = s.heatedUp ? 'fever' : s.milestone ? 'streak' : null;
    const timers = [after(350, 'reveal', cue ? null : done)];
    if (cue) timers.push(after(1200, cue, done));
    return () => timers.forEach(clearTimeout);
  }, [phase, intermission, meId, myFever]);

  useEffect(() => {
    const s = seen.current;
    if (phase !== 'finished' || s.finished) return undefined;
    // In step with the podium (the winner's block rises at about 1.6 s).
    const id = after(1500, 'fanfare', () => {
      s.finished = true;
    });
    return () => clearTimeout(id);
  }, [phase]);
}
