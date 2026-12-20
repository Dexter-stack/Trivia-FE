import { describe, expect, it, vi } from 'vitest';
import { subscribeToRoom } from './roomChannel';
import { createFakeEcho } from '../test/fakeEcho';
import { player, serverRound } from '../test/serverFixtures';

describe('subscribeToRoom', () => {
  it('joins the presence channel and turns events into actions', () => {
    const echo = createFakeEcho();
    const dispatch = vi.fn();
    subscribeToRoom(echo, 'ABC234', { dispatch });

    const ch = echo.channel('room.ABC234');
    expect(Object.keys(ch.listeners).sort()).toEqual(
      ['AnswerResult', 'HostChanged', 'MatchEnded', 'MatchStarted', 'PlayerJoined', 'PlayerLeft', 'RoomClosed', 'RoundEnded', 'RoundStarted', 'ScoreboardUpdated']
        .map((e) => `.${e}`)
        .sort(),
    );

    ch.cbs.here([{ id: 1, name: 'Ann' }, { id: 2, name: 'Bob' }]);
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'PRESENCE_HERE', ids: [1, 2] });
    ch.cbs.leaving({ id: 2 });
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'PRESENCE_LEAVING', id: 2 });

    echo.emit('room.ABC234', 'PlayerJoined', { player: player(3, 'Cy') });
    expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'PLAYER_JOINED' }));
    echo.emit('room.ABC234', 'RoundStarted', { round: serverRound(1) });
    expect(dispatch.mock.lastCall[0]).toMatchObject({ type: 'ROUND_STARTED', round: { number: 1 } });
  });

  it('survives a malformed event payload', () => {
    const echo = createFakeEcho();
    const dispatch = vi.fn();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    subscribeToRoom(echo, 'R', { dispatch });
    echo.emit('room.R', 'RoundStarted', { round: { number: 1 } }); // no puzzle
    expect(dispatch).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('reports connection status and resyncs after a reconnect only', () => {
    const echo = createFakeEcho('connecting');
    const onStatus = vi.fn();
    const onReconnect = vi.fn();
    subscribeToRoom(echo, 'R', { dispatch: vi.fn(), onStatus, onReconnect });

    echo.setConnection('connected'); // first connection
    expect(onReconnect).not.toHaveBeenCalled();
    echo.setConnection('unavailable');
    echo.setConnection('connected');
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(onStatus.mock.calls.map((c) => c[0])).toEqual(['connecting', 'connected', 'unavailable', 'connected']);
  });

  it('reports channel auth failures and leaves on unsubscribe', () => {
    const echo = createFakeEcho();
    const onStatus = vi.fn();
    const unsubscribe = subscribeToRoom(echo, 'R', { dispatch: vi.fn(), onStatus });
    echo.channel('room.R').cbs.error({ status: 403 });
    expect(onStatus).toHaveBeenLastCalledWith('auth_failed');

    unsubscribe();
    expect(echo.left).toEqual(['room.R']);
    echo.setConnection('connected');
    expect(onStatus).toHaveBeenCalledTimes(2); // initial + auth_failed; unbound after
  });
});
