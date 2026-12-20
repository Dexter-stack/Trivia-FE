import { describe, expect, it } from 'vitest';
import { EVENT_ADAPTERS, toAnswer, toRoom, toRoomState, toRound, toTile } from './adapters';
import { events, player, serverRoom, serverRound, serverState } from '../test/serverFixtures';

describe('adapters', () => {
  it('maps server tiles to UI tiles', () => {
    expect(toTile({ id: 'x1', type: 'emoji', value: '🐻' })).toEqual({ id: 'x1', type: 'object', display: '🐻' });
    expect(toTile({ id: 'x2', type: 'letter', value: 'B=W' })).toEqual({ id: 'x2', type: 'letter', display: 'B=W' });
  });

  it('maps a round, its mode, and the server clock offset', () => {
    const raw = serverRound(3);
    raw.puzzle.mode = 'complete_sentence';
    const receivedAt = Date.parse(raw.server_time) - 5000; // device clock 5s behind
    const round = toRound({ data: raw }, receivedAt);
    expect(round).toMatchObject({ id: 'round-3', number: 3, mode: 'sentence', category: 'Category 3' });
    expect(round.endsAt).toBe(Date.parse(raw.ends_at));
    expect(round.clockOffset).toBe(5000);
    expect(round.tiles).toHaveLength(3);
  });

  it('maps a room with players and the live round', () => {
    const room = toRoom(serverRoom({ status: 'playing', current_round: serverRound(1) }));
    expect(room).toMatchObject({ code: 'ABC234', status: 'playing', hostId: 9, maxPlayers: 20, roundsTotal: 10 });
    expect(room.players[0]).toEqual({ id: 1, name: 'Ann', score: 0, connected: true, isGuest: false });
    expect(room.currentRound.number).toBe(1);
  });

  it('reads the host, the share link and guest flags', () => {
    const room = toRoom(
      serverRoom({
        host: { id: 9, name: 'Hana' },
        join_url: 'https://trivia.test/room/ABC234',
        players: [player(1, 'Ann'), player(5, 'Gus', 0, { guest: true })],
      }),
    );
    expect(room).toMatchObject({ hostId: 9, hostName: 'Hana', joinUrl: 'https://trivia.test/room/ABC234' });
    expect(room.players.map((p) => p.isGuest)).toEqual([false, true]);
  });

  it('maps every Trivia-BE event payload to an action', () => {
    expect(EVENT_ADAPTERS.PlayerJoined(events.playerJoined(player(3, 'Cy')))).toEqual({
      type: 'PLAYER_JOINED',
      player: { id: 3, name: 'Cy', score: 0, connected: true, isGuest: false },
    });
    expect(EVENT_ADAPTERS.PlayerLeft(events.playerLeft(3, { removed: false, host_id: 2 }))).toEqual({
      type: 'PLAYER_LEFT',
      id: 3,
      removed: false,
      hostId: 2,
    });
    expect(EVENT_ADAPTERS.MatchStarted(events.matchStarted([player(1, 'Ann')]))).toEqual({
      type: 'MATCH_STARTED',
      patch: { roundsTotal: 10, roundSeconds: 30 },
      players: [{ id: 1, name: 'Ann', score: 0, connected: true, isGuest: false }],
    });
    const started = EVENT_ADAPTERS.RoundStarted(events.roundStarted(2), Date.now());
    expect(started).toMatchObject({ type: 'ROUND_STARTED', roundsTotal: 10, round: { number: 2 } });
    expect(EVENT_ADAPTERS.AnswerResult(events.answerResult(2, 2))).toEqual({
      type: 'ANSWER_RESULT',
      userId: 2,
      round: 2,
      correct: true,
    });
    expect(EVENT_ADAPTERS.ScoreboardUpdated(events.scoreboardUpdated([player(2, 'Bob', 90)])).players[0].score).toBe(90);

    const ended = EVENT_ADAPTERS.RoundEnded(
      events.roundEnded(2, [player(2, 'Bob', 90)], { results: [{ user_id: 2, correct: true, points: 90 }], isLast: true }),
    );
    expect(ended).toMatchObject({
      type: 'ROUND_ENDED',
      round: 2,
      isLastRound: true,
      results: [{ userId: 2, correct: true, points: 90 }],
      players: [{ id: 2, score: 90 }],
    });
    expect(ended.nextRoundAt).toBeGreaterThan(Date.now());

    expect(EVENT_ADAPTERS.HostChanged(events.hostChanged(2, 'Bob', 9, 'disconnected'))).toEqual({
      type: 'HOST_CHANGED',
      hostId: 2,
      hostName: 'Bob',
      previousHostId: 9,
      reason: 'disconnected',
    });
    expect(EVENT_ADAPTERS.RoomClosed(events.roomClosed())).toEqual({ type: 'ROOM_CLOSED', reason: 'host_left' });
    expect(EVENT_ADAPTERS.PlayerJoined(events.playerJoined(player(4, 'Gus', 0, { guest: true }))).player.isGuest).toBe(true);

    expect(EVENT_ADAPTERS.MatchEnded(events.matchEnded([player(1, 'Ann', 300)], [1]))).toMatchObject({
      type: 'MATCH_ENDED',
      winnerIds: [1],
      players: [{ id: 1, score: 300 }],
    });
  });

  describe('toRoomState (GET /state)', () => {
    it('maps a lobby', () => {
      const snap = toRoomState(serverState(serverRoom()));
      expect(snap).toMatchObject({ phase: 'lobby', round: null, intermission: null, me: null, winnerIds: null });
      expect(snap.room).toMatchObject({ code: 'ABC234', hostId: 9, players: [{ id: 1 }, { id: 2 }], currentRound: null });
      expect(snap.viewer).toEqual({ isHost: false, isPlayer: true });
    });

    it("tells the admin host (not a player) apart, and defaults older servers to player", () => {
      expect(toRoomState(serverState(serverRoom(), { meId: 9 })).viewer).toEqual({ isHost: true, isPlayer: false });
      const legacy = serverState(serverRoom());
      delete legacy.data.me.is_player;
      expect(toRoomState(legacy).viewer).toEqual({ isHost: false, isPlayer: true });
    });

    it('maps an open round and what I did in it', () => {
      const raw = serverRoom({ status: 'playing', current_round: serverRound(3) });
      const snap = toRoomState(serverState(raw, { me: { answered_correctly: true, round_points: 85, attempts: 2 } }));
      expect(snap).toMatchObject({ phase: 'round', round: { number: 3, mode: 'word' }, me: { round: 3, solved: true, points: 85 } });
      expect(snap.room.currentRound.number).toBe(3);
    });

    it('maps the intermission to the between-rounds screen', () => {
      const raw = serverRoom({ status: 'playing', rounds_total: 5, current_round: serverRound(5) });
      const at = '2026-06-01T12:00:35.000000Z';
      const snap = toRoomState(
        serverState(raw, { phase: 'intermission', nextRoundAt: at, roundResults: [{ user_id: 2, correct: true, points: 100 }] }),
      );
      expect(snap.phase).toBe('between');
      expect(snap.intermission).toEqual({
        round: 5,
        nextRoundAt: Date.parse(at),
        isLastRound: true,
        results: [{ userId: 2, correct: true, points: 100 }],
      });
    });

    it('maps a finished match with winners', () => {
      const snap = toRoomState(serverState(serverRoom({ status: 'finished' }), { winnerIds: [2] }));
      expect(snap).toMatchObject({ phase: 'finished', round: null, winnerIds: [2] });
    });
  });
});

describe('toAnswer', () => {
  it('maps the answer with its explanation and fun fact, tagged with the round', () => {
    expect(toAnswer({ text: ' WEAR ', tile_ids: ['a', 'b'], explanation: 'BEAR, B=W.', fun_fact: null }, 3)).toEqual({
      round: 3,
      text: 'WEAR',
      tileIds: ['a', 'b'],
      explanation: 'BEAR, B=W.',
      funFact: null,
    });
    expect(EVENT_ADAPTERS.RoundEnded(events.roundEnded(2, [], { answer: { text: 'CAB', tile_ids: ['x'], fun_fact: 'Cabriolet.' } })).answer)
      .toMatchObject({ round: 2, text: 'CAB', funFact: 'Cabriolet.' });
    expect(toAnswer(null, 3)).toBeNull();
    expect(toAnswer({ text: '', tile_ids: [] }, 3)).toBeNull();
    expect(toAnswer({ text: 'WEAR' }, null)).toBeNull();
  });
});
