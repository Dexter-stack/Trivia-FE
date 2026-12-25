import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import PracticeScreen, { dealPractice, practiceApi } from './PracticeScreen';
import { savePack, savedPack } from '../practice/store';
import { setOnline } from '../test/setup';

// Made-up practice puzzles: never a real puzzle's answer.
const sunny = {
  slug: 'demo-sunny-day',
  mode: 'sentence',
  category: 'Demo',
  prompt: 'Good weather',
  tiles: [
    { id: 's', type: 'word', value: 'SUNNY' },
    { id: 'd', type: 'word', value: 'DAY' },
    { id: 'c', type: 'word', value: 'COLD' },
  ],
  solution: ['s', 'd'],
  answer: 'Sunny day',
  explanation: 'SUNNY + DAY.',
  funFact: 'A made-up fact.',
  hint: { text: 'Two words about the weather.', rules: [] },
};
const pack = (version = 'v1', puzzles = [sunny]) => ({ category: 'Demo', version, puzzles });

function renderPractice(overrides = {}) {
  const api = {
    ...practiceApi,
    list: vi.fn().mockResolvedValue([{ category: 'Demo', puzzles: 1, version: 'v1' }]),
    download: vi.fn().mockResolvedValue(pack()),
    ...overrides,
  };
  render(
    <MemoryRouter>
      <PracticeScreen api={api} />
    </MemoryRouter>,
  );
  return api;
}

const bank = () => within(screen.getByRole('region', { name: 'Tile bank' }));

describe('practice packs', () => {
  it('downloads a pack, then plays it on the device with no stars', async () => {
    const user = userEvent.setup();
    const api = renderPractice();

    expect(screen.getByText('No packs yet. Download one below.')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Download Demo' }));
    expect(api.download).toHaveBeenCalledWith('Demo');
    expect(savedPack('Demo').version).toBe('v1');
    const mine = within(screen.getByRole('region', { name: 'Your packs' }));
    expect(mine.getByText('1 puzzles')).toBeInTheDocument();
    expect(await screen.findByText('You have every pack.')).toBeInTheDocument();

    await user.click(mine.getByRole('button', { name: 'Play Demo' }));
    expect(screen.getByLabelText('Practice: no stars')).toBeInTheDocument();
    expect(screen.getByText('Good weather')).toBeInTheDocument();

    // Wrong order, then right: checked locally.
    await user.click(bank().getByRole('button', { name: 'DAY' }));
    await user.click(bank().getByRole('button', { name: 'SUNNY' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByText('Not quite. Try again.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(bank().getByRole('button', { name: 'SUNNY' }));
    await user.click(bank().getByRole('button', { name: 'DAY' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    const reveal = within(await screen.findByRole('region', { name: 'The answer' }));
    expect(reveal.getByText('Sunny day')).toBeInTheDocument();
    expect(reveal.getByText('A made-up fact.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(screen.getByText('Practice is just for fun: nothing is saved, and it pays no stars.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play Again' }));
    expect(screen.getByText('Round 1 of 1')).toBeInTheDocument();
  });

  it('shows the hint and gives up locally', async () => {
    const user = userEvent.setup();
    savePack(pack());
    renderPractice();

    await user.click(screen.getByRole('button', { name: 'Play Demo' }));
    await user.click(screen.getByRole('button', { name: /Hint/ }));
    expect(await screen.findByText('Two words about the weather.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Give up/ }));
    expect(within(await screen.findByRole('region', { name: 'The answer' })).getByText('Sunny day')).toBeInTheDocument();
  });

  it('offers an update when the server has a newer pack, and removes packs', async () => {
    const user = userEvent.setup();
    savePack(pack('v1'));
    const api = renderPractice({
      list: vi.fn().mockResolvedValue([{ category: 'Demo', puzzles: 2, version: 'v2' }]),
      download: vi.fn().mockResolvedValue(pack('v2', [sunny, { ...sunny, slug: 'demo-2' }])),
    });

    expect(await screen.findByText('1 puzzles · update ready')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Demo' }));
    expect(api.download).toHaveBeenCalledWith('Demo');
    expect(await screen.findByText('2 puzzles')).toBeInTheDocument();
    expect(savedPack('Demo').version).toBe('v2');

    await user.click(screen.getByRole('button', { name: 'Remove Demo' }));
    expect(savedPack('Demo')).toBeNull();
    expect(screen.getByText('No packs yet. Download one below.')).toBeInTheDocument();
  });

  it('plays saved packs offline, without asking the server', async () => {
    const user = userEvent.setup();
    setOnline(false);
    savePack(pack());
    const api = renderPractice();

    expect(screen.getByText('Connect to the internet to download more packs.')).toBeInTheDocument();
    expect(api.list).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Play Demo' }));
    expect(screen.getByText('Round 1 of 1')).toBeInTheDocument();
  });

  it('says so when the browser has no room for a pack', async () => {
    const user = userEvent.setup();
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    renderPractice({ save: vi.fn(() => { throw full; }) });

    await user.click(await screen.findByRole('button', { name: 'Download Demo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your browser has no room to save this pack.');
  });

  it('shows the server error with a retry', async () => {
    const user = userEvent.setup();
    const api = renderPractice({ list: vi.fn().mockRejectedValueOnce(new Error('Server down')).mockResolvedValue([]) });

    expect(await screen.findByText('Server down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No practice packs yet. Check back soon.')).toBeInTheDocument();
  });

  it('deals at most 10 rounds, numbered from 1, with slots from the solution', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ ...sunny, slug: `demo-${i}` }));
    const game = dealPractice(pack('v1', many));

    expect(game.rounds).toHaveLength(10);
    expect(game.rounds.map((r) => r.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(game.rounds[0]).toMatchObject({ slots: 2, mode: 'sentence' });
    expect(game.rounds[0].tiles[0]).toEqual({ id: 's', type: 'word', display: 'SUNNY' });
  });
});
