import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import CompetitionLine from './CompetitionLine';
import { LevelSheet } from '../home/HomeSheets';

const renderIn = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Home competition line', () => {
  it('links to a live competition', async () => {
    renderIn(<CompetitionLine load={vi.fn().mockResolvedValue({ code: 'CUP123', name: 'Campus Cup', status: 'live' })} />);
    const link = await screen.findByRole('link', { name: /Campus Cup is live/ });
    expect(link).toHaveAttribute('href', '/competitions/CUP123');
    expect(link).toHaveTextContent('Play →');
  });

  it('shows nothing when there is none, or it can\'t load', async () => {
    const { container } = renderIn(<CompetitionLine load={vi.fn().mockRejectedValue(new Error('offline'))} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});

describe('level sheet badges', () => {
  it('lists the account\'s badges when the sheet opens', async () => {
    const loadBadges = vi.fn().mockResolvedValue([{ kind: 'competition_winner', label: '🏆 Campus Cup: Unilag', competition: 'CUP123' }]);
    renderIn(<LevelSheet open onClose={() => {}} xp={{ level: 3, total: 450, into: 50, forNext: 100, rankTitle: 'Learner', nextRank: null }} loadBadges={loadBadges} />);
    expect(await screen.findByRole('link', { name: '🏆 Campus Cup: Unilag' })).toHaveAttribute('href', '/competitions/CUP123');
  });
});
