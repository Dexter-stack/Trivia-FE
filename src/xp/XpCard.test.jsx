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
    const note = 'Friendly game: up to 100 XP a day, for your level only, not the boards.';
    render(<MemoryRouter><XpCard entry={entry(note)} /></MemoryRouter>);
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it('shows no note in ranked rooms', () => {
    const { container } = render(<MemoryRouter><XpCard entry={entry(null)} /></MemoryRouter>);
    expect(container.querySelector('.xp-card__note')).toBeNull();
  });
});
