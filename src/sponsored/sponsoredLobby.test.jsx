import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import SponsoredLobby from './SponsoredLobby';
import { liveStartText } from './LiveStart';
import { localTime } from './sponsoredFormat';

const room = (sponsored = {}, players = [{ id: 7, name: 'Ada', score: 0 }]) => ({
  code: 'ROOM42',
  hostId: 1,
  maxPlayers: 20,
  roundsTotal: 5,
  roundSeconds: 30,
  players,
  sponsored: {
    code: 'ACME234567',
    title: 'Acme Live Quiz',
    message: 'Good luck!',
    startsAt: Date.now() + 3_600_000,
    startMissed: false,
    brand: { name: 'Acme Data', logoUrl: null, colour: '#123ABC' },
    prize: null,
    clockOffset: 0,
    ...sponsored,
  },
});

const renderLobby = (props) => render(<MemoryRouter><SponsoredLobby meId={7} online={null} onStart={vi.fn()} onLeave={vi.fn()} isHost={false} {...props} /></MemoryRouter>);

describe('live sponsored lobby', () => {
  it('shows the game, when it starts in local time, and no room code, QR or Start for players', () => {
    const r = room();
    renderLobby({ room: r });
    expect(screen.getByRole('heading', { name: 'Acme Live Quiz' })).toBeInTheDocument();
    expect(screen.getByText('Sponsored by')).toBeInTheDocument();
    expect(screen.getByText(`The game starts at ${localTime(r.sponsored.startsAt)} (your time).`)).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.queryByText(/ROOM42|room code|PIN/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start/ })).not.toBeInTheDocument();
    expect(screen.getByText('Stay on this page: the game starts here for everyone at once.')).toBeInTheDocument();
    expect(screen.queryByText(/prize/i)).not.toBeInTheDocument();
  });

  it('gives the admin host Start now, locked until someone joins', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn().mockResolvedValue(undefined);
    const { rerender } = renderLobby({ room: room({ startsAt: null }, []), isHost: true, onStart });
    expect(screen.getByText('The game starts when the host starts it. Stay on this page.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start now' })).toBeDisabled();

    rerender(<MemoryRouter><SponsoredLobby room={room({ startsAt: null })} meId={1} online={null} isHost onStart={onStart} onLeave={vi.fn()} /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Start now' }));
    expect(onStart).toHaveBeenCalled();
  });

  it('words the start for each case', () => {
    const now = Date.parse('2027-01-10T17:00:00Z');
    expect(liveStartText({ startsAt: now + 60_000, startMissed: false }, now)).toMatch(/^The game starts at /);
    expect(liveStartText({ startsAt: now - 1, startMissed: false }, now)).toBe('Starting any moment: waiting for the host.');
    expect(liveStartText({ startsAt: now + 60_000, startMissed: true }, now)).toBe('Starting any moment: waiting for the host.');
    expect(liveStartText({ startsAt: null, startMissed: false }, now)).toBe('The game starts when the host starts it. Stay on this page.');
  });
});
