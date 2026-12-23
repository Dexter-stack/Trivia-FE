import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import XpCard from './XpCard';

const entry = (message) => ({
  eligible: true,
  earned: 100,
  breakdown: { correct: 100, speed: 0, streak: 0, finished: 0 },
  total: 100,
  level: 2,
  into: 0,
  forNext: 300,
  levelUp: false,
  message,
});

describe('XpCard', () => {
  it("shows the server's note under earned XP (friendly rooms)", () => {
    const note = 'Friendly game: up to 100 stars a day, for your level only, not the boards.';
    render(<MemoryRouter><XpCard entry={entry(note)} /></MemoryRouter>);
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it('shows the rank beside the level, the next one, and a toast on a new rank', () => {
    render(
      <MemoryRouter>
        <XpCard
          entry={{
            ...entry(null),
            breakdown: { correct: 100, speed: 40, streak: 20, finished: 0, fever: 20, boss: 180 },
            rankTitle: 'Learner',
            nextRank: { title: 'Sharp', level: 6, xp: 2500 },
            rankUp: true,
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Learner', { selector: '.xp-level__rank' })).toBeInTheDocument();
    expect(screen.getByText('Sharp at level 6')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('New rank: Learner!');
    const parts = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(parts).toEqual(['Correct answer +100', 'Speed bonus +40', 'Streak +20', '🔥 Fever +20', '👹 Boss round +180']);
  });

  it('shows no note in ranked rooms', () => {
    const { container } = render(<MemoryRouter><XpCard entry={entry(null)} /></MemoryRouter>);
    expect(container.querySelector('.xp-card__note')).toBeNull();
  });
});
