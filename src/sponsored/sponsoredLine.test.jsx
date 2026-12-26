import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import SponsoredLine from './SponsoredLine';
import SponsoredBy from './SponsoredBy';
import { sponsoredShareText } from './sponsoredFormat';

const renderIn = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);
const game = (extra = {}) => ({ code: 'ACME234567', title: 'Acme Quiz Night', status: 'live', brand: { name: 'Acme Data', logoUrl: null, colour: '#123ABC' }, prize: null, ...extra });

describe('Home sponsored card', () => {
  it('links to a live game with Sponsored by, and no prize text when there is none', async () => {
    renderIn(<SponsoredLine load={vi.fn().mockResolvedValue(game())} />);
    const link = await screen.findByRole('link', { name: /Acme Quiz Night/ });
    expect(link).toHaveAttribute('href', '/sponsored/ACME234567');
    expect(link).toHaveTextContent('Sponsored by Acme Data');
    expect(link).toHaveTextContent('Play →');
    expect(link.querySelector('small')).toHaveTextContent(/^Sponsored by Acme Data$/);
  });

  it('shows the prize when there is one, and "Soon" before the start', async () => {
    renderIn(<SponsoredLine load={vi.fn().mockResolvedValue(game({ status: 'scheduled', prize: 'Airtime' }))} />);
    const link = await screen.findByRole('link', { name: /Acme Quiz Night/ });
    expect(link).toHaveTextContent('🎁 Airtime');
    expect(link).toHaveTextContent('Soon →');
  });

  it('shows a live game\'s start time, and "soon" once that time has passed without a start', async () => {
    const later = Date.now() + 60 * 60 * 1000;
    const { unmount } = renderIn(<SponsoredLine load={vi.fn().mockResolvedValue(game({ status: 'scheduled', isLive: true, startsAt: later }))} />);
    const link = await screen.findByRole('link', { name: /Acme Quiz Night/ });
    expect(link.querySelector('small').textContent).toMatch(/· Live \d{1,2}:\d{2}\s?[ap]m$/i);
    expect(link).toHaveTextContent('Join →');
    unmount();

    renderIn(<SponsoredLine load={vi.fn().mockResolvedValue(game({ status: 'scheduled', isLive: true, startsAt: Date.now() - 60_000 }))} />);
    const waiting = await screen.findByRole('link', { name: /Acme Quiz Night/ });
    expect(waiting.querySelector('small')).toHaveTextContent(/· Live soon$/);
    expect(waiting).toHaveTextContent('Join →');
  });

  it('shows nothing when there is none, or it can\'t load', async () => {
    const { container } = renderIn(<SponsoredLine load={vi.fn().mockRejectedValue(new Error('offline'))} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Sponsored by', () => {
  it('shows the logo and name, and nothing without a brand', () => {
    const { container, rerender } = render(<SponsoredBy brand={{ name: 'Acme Data', logoUrl: 'https://x.example/a.png', colour: null }} size="strip" />);
    expect(screen.getByText('Sponsored by')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x.example/a.png');
    rerender(<SponsoredBy brand={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('sponsored share text', () => {
  it('keeps our game name and the brand in the text', () => {
    expect(sponsoredShareText({ title: 'Acme Quiz Night', brand: 'Acme Data', solved: null, puzzles: 10, url: 'https://x.example/s' })).toBe(
      '🧩 Play Acme Quiz Night (sponsored by Acme Data) on Rebus Puzzle Game: https://x.example/s',
    );
    expect(sponsoredShareText({ title: 'Acme Quiz Night', brand: 'Acme Data', solved: 8, puzzles: 10, rank: 3, url: 'https://x.example/s' })).toBe(
      "🧩 Acme Quiz Night (sponsored by Acme Data): I solved 8/10 on Rebus Puzzle Game. I'm #3. Can you beat me? https://x.example/s",
    );
    // After the end there's nothing left to beat.
    expect(sponsoredShareText({ title: 'Acme Quiz Night', brand: 'Acme Data', solved: 8, puzzles: 10, rank: 3, url: 'https://x.example/s', ended: true })).toBe(
      '🧩 Acme Quiz Night (sponsored by Acme Data): I solved 8/10 on Rebus Puzzle Game and finished #3. Play more at https://x.example/s',
    );
  });
});

describe('games list: when a live game runs', () => {
  it('gives the start time, or "starting soon" with no time or once the time has passed', async () => {
    const { whenText } = await import('../screens/SponsoredGamesScreen');
    const now = Date.parse('2026-12-26T16:00:00Z');
    expect(whenText({ isLive: true, status: 'scheduled', startsAt: now + 3_600_000 }, now)).toMatch(/^Live game · starts /);
    expect(whenText({ isLive: true, status: 'scheduled', startsAt: now - 60_000 }, now)).toBe('Live game · starting soon');
    expect(whenText({ isLive: true, status: 'scheduled', startsAt: null }, now)).toBe('Live game · starting soon');
    expect(whenText({ isLive: true, status: 'live', startsAt: now - 60_000 }, now)).toBe('Live game · playing now');
  });
});
