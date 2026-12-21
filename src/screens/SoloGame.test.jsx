import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import SoloGame from './SoloGame';
import { createServerCheck } from '../game/serverCheck';
import { jsonResponse } from '../test/fakeFetch';
import { sound } from '../sound/sound';

const bank = () => within(screen.getByRole('region', { name: 'Tile bank' }));
const answer = () => within(screen.getByRole('region', { name: 'Your answer' }));

const renderGame = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('SoloGame', () => {
  it('shows the round, score, badge, category and answer slots', () => {
    renderGame(<SoloGame />);
    expect(screen.getByText('Round 1 of 16')).toBeInTheDocument();
    expect(screen.getByText('Your answer (4 tiles)')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 0')).toBeInTheDocument();
    expect(screen.getByText('Target Word')).toBeInTheDocument();
    expect(screen.getByText('Gift wrapping')).toBeInTheDocument();
  });

  it('places tiles, removes one, clears, and solves round 1', async () => {
    const user = userEvent.setup();
    renderGame(<SoloGame />);

    await user.click(bank().getByRole('button', { name: 'R' }));
    await user.click(bank().getByRole('button', { name: 'T' }));
    expect(answer().getAllByRole('button')).toHaveLength(2);

    await user.click(answer().getByRole('button', { name: 'Remove T' }));
    expect(answer().getAllByRole('button')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(answer().queryAllByRole('button')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'I' }));
    await user.click(screen.getByRole('button', { name: 'R' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByText('Not quite. Try again.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    for (const name of ['R', 'I', 'B', '📦 swap X for N']) {
      await user.click(bank().getByRole('button', { name }));
    }
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByText('Correct! +60')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 60')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByText('Complete Sentence')).toBeInTheDocument();
  });

  it('shows a hint for every tile in the bank', async () => {
    const user = userEvent.setup();
    renderGame(<SoloGame />);
    await user.click(screen.getByRole('button', { name: 'Hint' }));
    const hints = within(screen.getByRole('region', { name: 'Hints' }));
    expect(hints.getAllByRole('listitem')).toHaveLength(6);
    expect(hints.getByText(/BOX becomes BON/)).toBeInTheDocument();
  });

  it('opens and closes the rebus guide', async () => {
    const user = userEvent.setup();
    renderGame(<SoloGame />);
    await user.click(screen.getByRole('button', { name: 'How to Read Rebus Clues' }));
    expect(screen.getByRole('dialog', { name: 'How to Read Rebus Clues' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('uses the injected check function and shows its errors', async () => {
    const user = userEvent.setup();
    const check = vi.fn().mockRejectedValue(new Error('Server unavailable'));
    renderGame(<SoloGame check={check} />);
    await user.click(bank().getByRole('button', { name: 'R' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(check).toHaveBeenCalledWith('r01', ['t1']);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
  });

  it('shows the results screen after the last round and can restart', async () => {
    const user = userEvent.setup();
    const rounds = [
      { id: 'x', mode: 'word', category: 'Test', tiles: [{ id: 't1', type: 'letter', display: 'A', hint: 'A' }] },
    ];
    const check = vi.fn().mockResolvedValue({ correct: true, points: 60, answer: 'A' });
    renderGame(<SoloGame rounds={rounds} check={check} />);
    await user.click(screen.getByRole('button', { name: 'A' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await user.click(await screen.findByRole('button', { name: 'See results' }));
    expect(screen.getByText('All rounds complete')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play Again' }));
    expect(screen.getByLabelText('Total score 0')).toBeInTheDocument();
  });
  it('plays against the server check: server points and score win', async () => {
    const user = userEvent.setup();
    const fetchImpl = jsonResponse(200, { data: { round: 1, correct: true, points: 84, score: 312 } });
    const check = createServerCheck('ROOM1', { baseUrl: 'https://api.test', token: 't', fetchImpl });
    renderGame(<SoloGame check={check} />);

    await user.click(bank().getByRole('button', { name: 'R' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));

    expect(await screen.findByText('Correct! +84')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 312')).toBeInTheDocument();
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ tile_ids: ['t1'] });
  });

  it('shows server rule errors and lets the player keep going', async () => {
    const user = userEvent.setup();
    const fetchImpl = jsonResponse(422, { message: 'This round is closed.' });
    const check = createServerCheck('ROOM1', { baseUrl: 'https://api.test', token: 't', fetchImpl });
    renderGame(<SoloGame check={check} />);

    await user.click(bank().getByRole('button', { name: 'R' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This round is closed.');
    expect(screen.getByRole('button', { name: 'Check Answer' })).toBeEnabled();
  });

  it('plays the wrong and correct sounds, and the round music while playing', async () => {
    const user = userEvent.setup();
    const play = vi.spyOn(sound, 'play');
    const music = vi.spyOn(sound, 'setMusic');
    renderGame(<SoloGame />);
    expect(music).toHaveBeenLastCalledWith('round');

    await user.click(bank().getByRole('button', { name: 'R' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await screen.findByText('Not quite. Try again.');
    expect(play).toHaveBeenCalledWith('wrong');
    expect(play).not.toHaveBeenCalledWith('correct');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    for (const name of ['R', 'I', 'B', '📦 swap X for N']) {
      await user.click(bank().getByRole('button', { name }));
    }
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await screen.findByText('Correct! +60');
    expect(play).toHaveBeenCalledWith('correct');
    play.mockRestore();
    music.mockRestore();
  });
});
