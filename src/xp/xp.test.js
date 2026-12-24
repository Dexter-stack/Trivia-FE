import { describe, expect, it } from 'vitest';
import { levelProgress, profileFromEntry, toXpEntry, toXpList, toXpProfile } from './xp';
import { EVENT_ADAPTERS, toRoomState } from '../multiplayer/adapters';
import { initialRoomState, roomReducer } from '../multiplayer/roomReducer';
import { guestXpEntry, serverRoom, serverRound, serverState, xpEntry } from '../test/serverFixtures';

const entry = xpEntry(1, {
  earned: 135,
  breakdown: { correct_answer: 100, speed_bonus: 25, streak_bonus: 10, game_finished: 0 },
  total: 535,
  level: 3,
  into: 135,
  forNext: 500,
  levelUp: true,
});

describe('XP adapters', () => {
  it('maps an account entry and a guest entry', () => {
    expect(toXpEntry(entry)).toEqual({
      userId: 1,
      eligible: true,
      earned: 135,
      breakdown: { correct: 100, speed: 25, streak: 10, finished: 0, fever: 0, boss: 0 },
      total: 535,
      level: 3,
      into: 135,
      forNext: 500,
      levelUp: true,
      rankTitle: null,
      nextRank: null,
      rankUp: false,
      fever: null,
      coins: 0,
      message: null,
    });
    expect(
      toXpEntry({
        ...entry,
        breakdown: { ...entry.breakdown, fever_bonus: 20, boss_bonus: 135 },
        rank_title: 'Learner',
        next_rank: { title: 'Sharp', level: 6, xp: 2500 },
        rank_up: true,
        fever: { fast_streak: 3, multiplier: 2 },
        coins_earned: 5,
      }),
    ).toMatchObject({
      coins: 5,
      breakdown: { fever: 20, boss: 135 },
      rankTitle: 'Learner',
      nextRank: { title: 'Sharp', level: 6, xp: 2500 },
      rankUp: true,
      fever: { fastStreak: 3, multiplier: 2 },
    });
    expect(toXpEntry(guestXpEntry(12))).toMatchObject({
      eligible: false,
      earned: 0,
      breakdown: null,
      level: null,
      message: 'Sign up to save your stars',
    });
    expect(toXpList(undefined)).toBeNull();
  });

  it('maps profiles, and turns an entry into a profile for Home', () => {
    expect(toXpProfile({ eligible: true, total_xp: 99, level: 1, xp_into_level: 99, xp_for_next_level: 100, message: null })).toEqual({
      eligible: true, total: 99, level: 1, into: 99, forNext: 100, rankTitle: null, nextRank: null, message: null,
    });
    expect(toXpProfile(undefined)).toBeNull();
    expect(profileFromEntry(toXpEntry(entry))).toEqual({
      eligible: true, total: 535, level: 3, into: 135, forNext: 500, rankTitle: null, nextRank: null, message: null,
    });
    expect(profileFromEntry(toXpEntry(guestXpEntry(12)))).toBeNull();
  });

  it('works out progress through a level', () => {
    expect(levelProgress({ into: 135, forNext: 500 })).toBe(0.27);
    expect(levelProgress({ into: 900, forNext: 500 })).toBe(1);
    expect(levelProgress({ into: null, forNext: 500 })).toBeNull();
  });

  it('reads XP from RoundEnded, MatchEnded and /state', () => {
    const ended = EVENT_ADAPTERS.RoundEnded({ round: 2, results: [], xp: [entry] });
    expect(ended.xp).toEqual({ scope: 2, entries: [toXpEntry(entry)] });
    expect(EVENT_ADAPTERS.RoundEnded({ round: 2, results: [] }).xp).toBeNull();
    expect(EVENT_ADAPTERS.MatchEnded({ winner_ids: [1], xp: [entry] }).xp).toEqual({ scope: 'match', entries: [toXpEntry(entry)] });

    const raw = serverRoom({ status: 'playing', current_round: serverRound(2) });
    const me = { xp: { eligible: true, total_xp: 535, level: 3, xp_into_level: 135, xp_for_next_level: 500, message: null } };
    const between = toRoomState(serverState(raw, { phase: 'intermission', xp: [entry], me }));
    expect(between.xp).toEqual({ scope: 2, entries: [toXpEntry(entry)] });
    expect(between.myXp).toMatchObject({ eligible: true, level: 3 });
    expect(toRoomState(serverState({ ...raw, status: 'finished' }, { phase: 'finished', xp: [entry] })).xp.scope).toBe('match');
    expect(toRoomState(serverState(raw, { phase: 'round', xp: [entry] })).xp).toBeNull();
  });

  it('keeps XP for the ended round, clears it for the next, and prefers the game XP at the end', () => {
    const room = { code: 'ABC234', status: 'playing', players: [] };
    let state = { ...initialRoomState, phase: 'round', room, round: { number: 2 } };
    const roundXp = { scope: 2, entries: [toXpEntry(entry)] };
    state = roomReducer(state, { type: 'ROUND_ENDED', round: 2, results: [], xp: roundXp });
    expect(state.xp).toBe(roundXp);

    const ended = roomReducer(state, { type: 'MATCH_ENDED', winnerIds: [1], xp: { scope: 'match', entries: [] } });
    expect(ended.xp.scope).toBe('match');
    // No game XP sent: the last round's XP is not shown as the game's.
    expect(roomReducer(state, { type: 'MATCH_ENDED', winnerIds: [1] }).xp).toBeNull();

    const next = roomReducer(state, { type: 'ROUND_STARTED', round: { number: 3, endsAt: Date.now() + 30000 } });
    expect(next.xp).toBeNull();
  });
});
