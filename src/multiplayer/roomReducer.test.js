import { describe, expect, it } from 'vitest';
import { initialRoomState, roomReducer, standings } from './roomReducer';
import { toPlayer, toRoom, toRoomState, toRound } from './adapters';
import { player, serverRoom, serverRound, serverState } from '../test/serverFixtures';

const run = (state, ...actions) => actions.reduce(roomReducer, state);
const lobby = () => run(initialRoomState, { type: 'ROOM_LOADED', room: toRoom(serverRoom()), now: Date.now() });
const round = (n, opts) => toRound(serverRound(n, opts), Date.now());

describe('roomReducer', () => {
  it('loads a lobby', () => {
    const s = lobby();
    expect(s.phase).toBe('lobby');
    expect(s.room.players).toHaveLength(2);
  });

  it('loads a running match into the live round, or between rounds if it has ended', () => {
    const live = toRoom(serverRoom({ status: 'playing', current_round: serverRound(2) }));
    expect(run(initialRoomState, { type: 'ROOM_LOADED', room: live, now: Date.now() }).phase).toBe('round');
    const over = toRoom(serverRoom({ status: 'playing', current_round: serverRound(2, { secondsLeft: -1 }) }));
    expect(run(initialRoomState, { type: 'ROOM_LOADED', room: over, now: Date.now() }).phase).toBe('between');
  });

  it('shows an error only if nothing has loaded yet', () => {
    expect(run(initialRoomState, { type: 'LOAD_ERROR', message: 'No room' })).toMatchObject({ phase: 'error', error: 'No room' });
  });

  it('adds joiners and removes leavers in the lobby; marks them offline mid-match', () => {
    let s = run(lobby(), { type: 'PLAYER_JOINED', player: toPlayer(player(3, 'Cy')) });
    expect(s.room.players.map((p) => p.name)).toEqual(['Ann', 'Bob', 'Cy']);
    expect(run(s, { type: 'PLAYER_LEFT', id: 3 }).room.players).toHaveLength(2);
    s = run(s, { type: 'MATCH_STARTED', patch: {} }, { type: 'PLAYER_LEFT', id: 3 });
    expect(s.room.players.find((p) => p.id === 3).connected).toBe(false);
  });

  it('uses the server\'s removed flag and host hand-over on PlayerLeft', () => {
    const s = run(lobby(), { type: 'PLAYER_LEFT', id: 1, removed: true, hostId: 2 });
    expect(s.room.players.map((p) => p.id)).toEqual([2]);
    expect(s.room.hostId).toBe(2);
  });

  it('keeps the room and records a sync error when a resync fails', () => {
    const s = run(lobby(), { type: 'LOAD_ERROR', message: 'offline' });
    expect(s).toMatchObject({ phase: 'lobby', syncError: 'offline' });
    expect(run(s, { type: 'ROOM_LOADED', room: toRoom(serverRoom()), now: Date.now() }).syncError).toBeNull();
  });

  it('tracks presence', () => {
    const s = run(lobby(), { type: 'PRESENCE_HERE', ids: [1] }, { type: 'PRESENCE_JOINING', id: 2 }, { type: 'PRESENCE_LEAVING', id: 1 });
    expect(s.online).toEqual([2]);
  });

  it('runs a match: start, rounds, solves, scores, end', () => {
    let s = run(lobby(), { type: 'MATCH_STARTED', patch: { roundsTotal: 5 } });
    expect(s.room.roundsTotal).toBe(5);
    expect(s.phase).toBe('between');

    s = run(s, { type: 'ROUND_STARTED', round: round(1) });
    expect(s).toMatchObject({ phase: 'round', solvedBy: [] });
    expect(s.room.status).toBe('playing');

    s = run(
      s,
      { type: 'ANSWER_RESULT', userId: 2, round: 1, correct: true },
      { type: 'ANSWER_RESULT', userId: 2, round: 1, correct: true },
      { type: 'ANSWER_RESULT', userId: 1, round: 1, correct: false },
      { type: 'ANSWER_RESULT', userId: 1, round: 0, correct: true },
    );
    expect(s.solvedBy).toEqual([2]);

    s = run(s, { type: 'MY_SCORE', userId: 1, score: 75 });
    expect(s.room.players.find((p) => p.id === 1).score).toBe(75);

    s = run(s, {
      type: 'ROUND_ENDED',
      round: 1,
      players: [toPlayer(player(2, 'Bob', 90))],
      isLastRound: false,
      nextRoundAt: 123,
      results: [{ userId: 2, correct: true, points: 90 }],
    });
    expect(s.phase).toBe('between');
    expect(s.intermission).toEqual({ round: 1, nextRoundAt: 123, isLastRound: false, results: [{ userId: 2, correct: true, points: 90 }] });
    expect(s.room.players.find((p) => p.id === 2).score).toBe(90);

    s = run(s, { type: 'ROUND_STARTED', round: round(2) });
    expect(s).toMatchObject({ phase: 'round', solvedBy: [], intermission: null });
    expect(s.round.number).toBe(2);

    s = run(s, { type: 'MATCH_ENDED', players: [toPlayer(player(1, 'Ann', 200))], winnerIds: [1] });
    expect(s.phase).toBe('finished');
    expect(s.winnerIds).toEqual([1]);
    expect(s.room.status).toBe('finished');
    expect(s.room.players.find((p) => p.id === 1).score).toBe(200);
  });

  it('ignores stale rounds and a duplicate RoundStarted', () => {
    let s = run(lobby(), { type: 'ROUND_STARTED', round: round(2) }, { type: 'ANSWER_RESULT', userId: 2, round: 2, correct: true });
    expect(run(s, { type: 'ROUND_STARTED', round: round(1) })).toBe(s);
    expect(run(s, { type: 'ROUND_STARTED', round: round(2) })).toBe(s);
    expect(run(s, { type: 'ROUND_ENDED', round: 1 }).phase).toBe('round');
    // A REST sync with an older round does not roll back.
    const older = toRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    s = run(s, { type: 'ROOM_LOADED', room: older, now: Date.now() });
    expect(s.round.number).toBe(2);
    expect(s.solvedBy).toEqual([2]);
  });

  it('rebuilds everything from a state snapshot, trusting the server phase', () => {
    // ends_at is still in the future, but the server says the round is over.
    const raw = serverRoom({ status: 'playing', current_round: serverRound(2) });
    const snapshot = toRoomState(
      serverState(raw, {
        phase: 'intermission',
        nextRoundAt: new Date(Date.now() + 5000).toISOString(),
        roundResults: [
          { user_id: 1, correct: false, points: 0 },
          { user_id: 2, correct: true, points: 90 },
        ],
      }),
    );
    const s = run(initialRoomState, { type: 'STATE_LOADED', snapshot });
    expect(s).toMatchObject({ phase: 'between', solvedBy: [2], intermission: { round: 2 }, me: { round: 2, solved: false } });
  });

  it('keeps live-round progress when a snapshot of the same round arrives', () => {
    const raw = serverRoom({ status: 'playing', current_round: serverRound(2) });
    let s = run(lobby(), { type: 'ROUND_STARTED', round: round(2) }, { type: 'ANSWER_RESULT', userId: 2, round: 2, correct: true });
    s = run(s, { type: 'STATE_LOADED', snapshot: toRoomState(serverState(raw)) });
    expect(s).toMatchObject({ phase: 'round', solvedBy: [2] });
  });

  it('ignores a snapshot older than a round already received by event', () => {
    const older = toRoomState(serverState(serverRoom({ status: 'playing', current_round: serverRound(1) })));
    const s = run(lobby(), { type: 'ROUND_STARTED', round: round(2) }, { type: 'LOAD_ERROR', message: 'x' });
    const next = run(s, { type: 'STATE_LOADED', snapshot: older });
    expect(next.round.number).toBe(2);
    expect(next.syncError).toBeNull();
  });

  it('merges scoreboard updates', () => {
    const s = run(lobby(), { type: 'SCOREBOARD_UPDATED', players: [toPlayer(player(1, 'Ann', 60)), toPlayer(player(4, 'Di', 10))] });
    expect(s.room.players.map((p) => [p.name, p.score])).toEqual([
      ['Ann', 60],
      ['Bob', 0],
      ['Di', 10],
    ]);
  });
});

describe('standings', () => {
  it('ranks by score with shared ranks for ties', () => {
    const ranked = standings([
      { id: 1, name: 'Ann', score: 50 },
      { id: 2, name: 'Bob', score: 90 },
      { id: 3, name: 'Cy', score: 50 },
    ]);
    expect(ranked.map((p) => [p.name, p.rank])).toEqual([
      ['Bob', 1],
      ['Ann', 2],
      ['Cy', 2],
    ]);
  });
});
