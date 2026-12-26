import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { setToken } from '../api/token';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';
import * as adminApi from '../api/adminPuzzles';
import { changes, emptyForm, fromPuzzle, toPayload } from './puzzleForm';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('../api/adminPuzzles', () => ({
  listPuzzles: vi.fn(),
  getPuzzle: vi.fn(),
  createPuzzle: vi.fn(),
  updatePuzzle: vi.fn(),
}));
vi.mock('../api/admin', () => ({
  approvePuzzle: vi.fn(),
  rejectPuzzle: vi.fn(),
  adminApi: {
    overview: vi.fn().mockResolvedValue({
      attention: [],
      players: { new: 0, new_accounts: 0, new_guests: 0, active: 0 },
      games: { room: 0, solo: 0, daily: 0, challenge: 0, total: 0 },
      return: { day1: { cohort: 0, returned: 0, rate: null }, day7: { cohort: 0, returned: 0, rate: null } },
      daily: { started: 0, finished: 0, solved: 0, completion_rate: null },
      shares: { total: 0, by_kind: { daily: 0, challenge: 0, room: 0 }, challenge_links: 0 },
      guest_signups: 0,
      from: '2026-12-20',
      to: '2026-12-26',
    }),
  },
}));

const cab = {
  id: 7,
  slug: 'cab',
  mode: 'target_word',
  difficulty: 'standard',
  category: 'Travel',
  prompt: null,
  answer: 'CAB',
  explanation: '🐱 is a CAT. Swap the T for a B: CAT becomes CAB.',
  fun_fact: null,
  hint: { text: 'A taxi.', rules: ['letter_swap'] },
  answer_tiles: [
    { type: 'emoji', value: '🐱' },
    { type: 'letter', value: 'T=B' },
  ],
  decoys: [{ type: 'emoji', value: '🐶' }],
  active: true,
  source: 'seed',
  edited_at: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  setToken('tok');
  authApi.fetchMe.mockResolvedValue({ id: 3, name: 'Quiz Master', is_admin: true });
});
afterEach(() => setToken(null));

describe('puzzle form helpers', () => {
  it('sends only changed fields, and tiles always with decoys', () => {
    const before = fromPuzzle(cab);
    expect(changes(before, { ...before, explanation: 'New.' })).toEqual({ explanation: 'New.' });
    const moreDecoys = { ...before, decoys: [...before.decoys, { type: 'number', value: '4' }] };
    expect(Object.keys(changes(before, moreDecoys)).sort()).toEqual(['answer_tiles', 'decoys']);
    expect(changes(before, before)).toEqual({});
  });

  it('turns empty optional fields into null and trims', () => {
    const p = toPayload({ ...emptyForm(), category: ' Food ', funFact: '  ', prompt: '' });
    expect(p).toMatchObject({ category: 'Food', fun_fact: null, prompt: null, hint: { text: '', rules: [] } });
  });
});

describe('admin puzzle screens', () => {
  it('is for admins only', async () => {
    authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
    renderApp('/admin/puzzles');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(adminApi.listPuzzles).not.toHaveBeenCalled();
  });

  it('lists puzzles from Profile, and filters them', async () => {
    const user = userEvent.setup();
    adminApi.listPuzzles.mockResolvedValue({ puzzles: [cab, { ...cab, id: 8, answer: 'OLD', active: false }], page: 1, lastPage: 1, total: 2 });
    renderApp('/');
    await user.click(await screen.findByRole('link', { name: 'Profile' }));
    await user.click(await screen.findByRole('link', { name: 'Admin' }));
    await user.click(await screen.findByRole('link', { name: 'Puzzles' }));

    const list = within(await screen.findByRole('list', { name: 'Puzzles' }));
    expect(list.getByRole('link', { name: /CAB/ })).toHaveAttribute('href', '/admin/puzzles/7');
    expect(list.getByText('off')).toBeInTheDocument();
    const none = { difficulty: undefined, status: undefined, category: undefined, flag: undefined, search: '', page: 1 };
    expect(adminApi.listPuzzles).toHaveBeenLastCalledWith(none);

    await user.selectOptions(screen.getByLabelText('Difficulty'), 'beginner');
    await user.selectOptions(screen.getByLabelText('Status'), 'off');
    await user.selectOptions(screen.getByLabelText('Solve rate'), 'hard');
    await user.type(screen.getByLabelText('Search answers'), 'ca{Enter}');
    expect(adminApi.listPuzzles).toHaveBeenLastCalledWith({ ...none, difficulty: 'beginner', status: 'off', flag: 'hard', search: 'ca' });
  });

  it('edits a puzzle, sending only what changed, and shows server errors', async () => {
    const user = userEvent.setup();
    adminApi.getPuzzle.mockResolvedValue(cab);
    renderApp('/admin/puzzles/7');

    const explanation = await screen.findByLabelText(/Explanation/);
    expect(screen.getByRole('heading', { name: 'Edit CAB' })).toBeInTheDocument();
    expect(screen.getByText(`${[...cab.explanation].length} / 140`)).toBeInTheDocument();
    await user.clear(explanation);
    await user.type(explanation, 'CAT with T=B.');
    adminApi.updatePuzzle.mockResolvedValueOnce({ ...cab, explanation: 'CAT with T=B.', source: 'seed' });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(adminApi.updatePuzzle).toHaveBeenCalledWith('7', { explanation: 'CAT with T=B.' });
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');

    // New tiles while the puzzle is in play: 409
    await user.click(screen.getByRole('button', { name: 'Remove Decoy 1' }));
    adminApi.updatePuzzle.mockRejectedValueOnce(
      new ApiError('This puzzle is being played right now; change its tiles after the round ends.', 409),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(adminApi.updatePuzzle).toHaveBeenLastCalledWith('7', {
      answer_tiles: [
        { type: 'emoji', value: '🐱' },
        { type: 'letter', value: 'T=B' },
      ],
      decoys: [],
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('being played right now');

    // A 422 on a tile shows next to that tile
    adminApi.updatePuzzle.mockRejectedValueOnce(
      new ApiError('Invalid.', 422, { 'answer_tiles.1.value': ['The value may not be greater than 20 characters.'] }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('The value may not be greater than 20 characters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Answer tile 2 value')).toHaveAttribute('aria-invalid', 'true');
  });

  it('creates a puzzle after checking the required fields', async () => {
    const user = userEvent.setup();
    adminApi.createPuzzle.mockResolvedValue({ ...cab, id: 31, source: 'admin' });
    adminApi.getPuzzle.mockResolvedValue({ ...cab, id: 31, source: 'admin' });
    renderApp('/admin/puzzles/new');

    await user.click(await screen.findByRole('button', { name: 'Create puzzle' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please fix the highlighted fields.');
    expect(screen.getByText('Enter an explanation.')).toBeInTheDocument();
    expect(adminApi.createPuzzle).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: 'Standard' }));
    await user.type(screen.getByLabelText('Category'), 'Travel');
    await user.type(screen.getByLabelText('Answer'), 'CAB');
    await user.type(screen.getByLabelText('Answer tile 1 value'), '🐱');
    await user.click(screen.getAllByRole('button', { name: '+ Add tile' })[0]);
    await user.selectOptions(screen.getByLabelText('Answer tile 2 type'), 'letter');
    await user.type(screen.getByLabelText('Answer tile 2 value'), 'T=B');
    await user.type(screen.getByLabelText(/Explanation/), 'CAT with T=B.');
    await user.type(screen.getByLabelText('Hint'), 'A taxi.');
    await user.click(screen.getByRole('checkbox', { name: /Letter swap/ }));
    expect(within(screen.getByLabelText('Answer tile preview')).getAllByRole('button')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Create puzzle' }));

    expect(adminApi.createPuzzle).toHaveBeenCalledWith({
      mode: 'target_word',
      difficulty: 'standard',
      category: 'Travel',
      prompt: null,
      answer: 'CAB',
      explanation: 'CAT with T=B.',
      fun_fact: null,
      hint: { text: 'A taxi.', rules: ['letter_swap'] },
      answer_tiles: [
        { type: 'emoji', value: '🐱' },
        { type: 'letter', value: 'T=B' },
      ],
      decoys: [],
      active: true,
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Puzzle created.');
    expect(adminApi.getPuzzle).toHaveBeenCalledWith('31');
  });
});
