import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import SoloGame from './SoloGame';
import { sound } from '../sound/sound';
import { ApiError } from '../api/client';
import { setToken } from '../api/token';

const bank = () => within(screen.getByRole('region', { name: 'Tile bank' }));
const answer = () => within(screen.getByRole('region', { name: 'Your answer' }));

// What toSoloGame returns: tiles only, never a solution.
const GAME = {
  id: 'G1',
  score: 0,
  maxScore: 120,
  rounds: [
    {
      id: '1',
      number: 1,
      mode: 'word',
      category: 'Everyday',
      prompt: 'What you do with clothes',
      slots: 2,
      tiles: [
        { id: 'ear', type: 'object', display: '👂' },
        { id: 's', type: 'letter', display: 'S' },
        { id: 'w', type: 'letter', display: 'W' },
      ],
    },
    {
      id: '2',
      number: 2,
      mode: 'sentence',
      category: 'Nature',
      prompt: null,
      slots: 1,
      tiles: [{ id: 'sun', type: 'object', display: '☀️' }],
    },
  ],
};

const REVEAL = {
  round: 1,
  text: 'WEAR',
  tileIds: ['w', 'ear'],
  explanation: 'W + 👂 EAR = WEAR.',
  funFact: 'Your ears help you balance.',
};

const XP = {
  eligible: true,
  earned: 100,
  breakdown: { correct: 100, speed: 0, streak: 0, finished: 0 },
  total: 100,
  level: 2,
  into: 0,
  forNext: 300,
  levelUp: true,
  message: null,
};

const GUEST_XP = { eligible: false, earned: 0, breakdown: null, message: 'Sign up to save your stars' };

/** A fake server: round 1 is W then 👂; round 2 is ☀️. */
function fakeApi({ xp = XP, start } = {}) {
  let score = 0;
  const checkFn = vi.fn(async (roundId, tileIds) => {
    const right = roundId === '1' ? ['w', 'ear'] : ['sun'];
    if (JSON.stringify(tileIds) !== JSON.stringify(right)) return { correct: false, points: 0, answer: null, score };
    score += 60;
    return {
      correct: true,
      points: 60,
      answer: null,
      score,
      reveal: roundId === '1' ? REVEAL : { round: 2, text: 'SUN', tileIds: ['sun'], explanation: null, funFact: null },
      xp,
    };
  });
  return {
    categories: vi.fn().mockResolvedValue(CATEGORIES),
    start: start ?? vi.fn().mockResolvedValue(GAME),
    check: vi.fn(() => checkFn),
    checkFn,
    hint: vi.fn().mockResolvedValue({ text: '👂 is an EAR. W is just a letter.', rules: [] }),
    giveUp: vi.fn().mockResolvedValue({ score, reveal: REVEAL }),
    shown: vi.fn().mockResolvedValue(undefined),
  };
}

const CATEGORIES = {
  categories: [
    { name: 'Animals & Nature', puzzles: 21, beginner: 13, standard: 8, playable: true },
    { name: 'Football', puzzles: 6, beginner: 2, standard: 4, playable: false },
  ],
  mix: { puzzles: 27, beginner: 15, standard: 12 },
  minPuzzles: 15,
};

const renderPicker = (api) => render(<MemoryRouter>{<SoloGame api={api} />}</MemoryRouter>);

/** Render, then start with the default pick (Mix). */
async function renderGame(api) {
  renderPicker(api);
  await userEvent.click(await screen.findByRole('button', { name: 'Start' }));
}

async function solveRoundOne(user) {
  await user.click(bank().getByRole('button', { name: 'W' }));
  await user.click(bank().getByRole('button', { name: '👂' }));
  await user.click(screen.getByRole('button', { name: 'Check Answer' }));
}

describe('SoloGame', () => {
  it('starts a game on the server and shows the first round', async () => {
    const api = fakeApi();
    await renderGame(api);

    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
    expect(api.start).toHaveBeenCalledTimes(1);
    expect(api.start).toHaveBeenCalledWith({ category: null });
    expect(api.check).toHaveBeenCalledWith('G1');
    expect(screen.getByText('Your answer (2 tiles)')).toBeInTheDocument();
    expect(screen.getByText('Target Word')).toBeInTheDocument();
    expect(screen.getByText('Everyday')).toBeInTheDocument();
    expect(screen.getByText('What you do with clothes')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 0')).toBeInTheDocument();
  });

  it('shows an error with a retry when the game cannot start', async () => {
    const user = userEvent.setup();
    const start = vi.fn().mockRejectedValueOnce(new Error('Could not reach the server.')).mockResolvedValue(GAME);
    await renderGame(fakeApi({ start }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
  });

  it('places, removes and clears tiles, and sends the order to the server', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await user.click(bank().getByRole('button', { name: 'S' }));
    await user.click(bank().getByRole('button', { name: 'W' }));
    expect(answer().getAllByRole('button')).toHaveLength(2);
    await user.click(answer().getByRole('button', { name: 'Remove S' }));
    expect(answer().getAllByRole('button')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(answer().queryAllByRole('button')).toHaveLength(0);

    await user.click(bank().getByRole('button', { name: '👂' }));
    await user.click(bank().getByRole('button', { name: 'W' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    expect(await screen.findByText('Not quite. Try again.')).toBeInTheDocument();
    expect(api.checkFn).toHaveBeenLastCalledWith('1', ['ear', 'w']);
    expect(screen.queryByText('The answer was')).not.toBeInTheDocument();
  });

  it('after a solve shows the server score, the answer with its explanation and fun fact, and the XP card', async () => {
    const user = userEvent.setup();
    await renderGame(fakeApi());
    await screen.findByText('Round 1 of 2');

    await solveRoundOne(user);

    expect(await screen.findByText('Correct! +60')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 60')).toBeInTheDocument();
    const reveal = within(screen.getByRole('region', { name: 'The answer' }));
    expect(reveal.getByText('WEAR')).toBeInTheDocument();
    expect(reveal.getByText('W + 👂 EAR = WEAR.')).toBeInTheDocument();
    expect(reveal.getByText('Your ears help you balance.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Stars this round' })).toBeInTheDocument();
    expect(screen.getByText("Level up! You're level 2")).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByText('Complete Sentence')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'The answer' })).not.toBeInTheDocument();
  });

  it('asks a signed-out player to sign up instead of showing XP', async () => {
    const user = userEvent.setup();
    await renderGame(fakeApi({ xp: GUEST_XP }));
    await screen.findByText('Round 1 of 2');

    await solveRoundOne(user);

    expect(await screen.findByText('Sign up to save your stars')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeInTheDocument();
  });

  it('fetches the hint from the server once per round', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await user.click(screen.getByRole('button', { name: 'Hint' }));
    const hint = within(screen.getByRole('region', { name: 'Hint' }));
    expect(await hint.findByText('👂 is an EAR. W is just a letter.')).toBeInTheDocument();
    expect(api.hint).toHaveBeenCalledWith('G1', 1);

    await user.click(hint.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Hint' }));
    expect(api.hint).toHaveBeenCalledTimes(1);
  });

  it('shows a hint error and retries when the hint is opened again', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    api.hint.mockRejectedValueOnce(new Error('Too many requests.'));
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await user.click(screen.getByRole('button', { name: 'Hint' }));
    expect(await screen.findByText(/Too many requests\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Hint' }));
    expect(await screen.findByText('👂 is an EAR. W is just a letter.')).toBeInTheDocument();
  });

  it('gives up: shows the answer with no points, then moves on', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await user.click(screen.getByRole('button', { name: 'Give up' }));

    expect(api.giveUp).toHaveBeenCalledWith('G1', 1);
    expect(await screen.findByText('Answer shown')).toBeInTheDocument();
    expect(screen.getByText('No points this round.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'The answer' })).getByText('WEAR')).toBeInTheDocument();
    expect(screen.getByLabelText('Total score 0')).toBeInTheDocument();
    // The right tiles slide into place for a moment, in order: W then 👂.
    const flash = document.querySelector('.near-miss');
    expect(flash).toHaveTextContent('The answer was');
    expect(within(flash).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('W'), expect.stringContaining('👂')]);
    await waitFor(() => expect(document.querySelector('.near-miss')).toBeNull(), { timeout: 2500 });
    expect(screen.queryByRole('button', { name: 'Check Answer' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByText('Round 2 of 2')).toBeInTheDocument();
  });

  it('tells the server when each puzzle appears (for timing a challenge), and carries on if that fails', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    api.shown.mockRejectedValue(new Error('offline'));
    await renderGame(api);
    await screen.findByText('Round 1 of 2');
    await waitFor(() => expect(api.shown).toHaveBeenCalledWith('G1', 1));

    await user.click(screen.getByRole('button', { name: 'Give up' }));
    await waitFor(() => expect(document.querySelector('.near-miss')).toBeNull(), { timeout: 2500 });
    expect(api.shown).toHaveBeenCalledTimes(1); // the answer on screen is not a new puzzle

    await user.click(screen.getByRole('button', { name: 'Next round' }));
    await waitFor(() => expect(api.shown).toHaveBeenCalledWith('G1', 2));
    expect(api.shown).toHaveBeenCalledTimes(2);
  });

  it('shows check errors and lets the player try again', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    api.checkFn.mockRejectedValueOnce(new Error('Server unavailable'));
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await solveRoundOne(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Server unavailable');
    expect(screen.getByRole('button', { name: 'Check Answer' })).toBeEnabled();
  });

  it('shows the results with the server maximum, and Play Again starts a new game', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderGame(api);
    await screen.findByText('Round 1 of 2');

    await solveRoundOne(user);
    await user.click(await screen.findByRole('button', { name: 'Next round' }));
    await user.click(bank().getByRole('button', { name: '☀️' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await user.click(await screen.findByRole('button', { name: 'See results' }));

    expect(screen.getByText('All rounds complete')).toBeInTheDocument();
    expect(screen.getByText('out of 120 possible')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Play Again' }));
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
    expect(api.start).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Total score 0')).toBeInTheDocument();
  });

  it('starts on a category picker: Mix by default, small categories coming soon', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    renderPicker(api);

    expect(await screen.findByRole('radio', { name: /Animals & Nature/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Mix/ })).toBeChecked();
    expect(screen.getByText('Every category · 27 puzzles')).toBeInTheDocument();
    expect(screen.getByText('21 puzzles')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Football/ })).toBeDisabled();
    expect(screen.getByText('6 of 15 puzzles')).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    expect(api.start).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: /Animals & Nature/ }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
    expect(api.start).toHaveBeenCalledWith({ category: 'Animals & Nature' });
  });

  it('plays Mix when the categories cannot load', async () => {
    const user = userEvent.setup();
    const api = { ...fakeApi(), categories: vi.fn().mockRejectedValue(new Error('offline')) };
    renderPicker(api);

    expect(await screen.findByText('Could not load the categories, so Mix it is.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start' }));
    expect(await screen.findByText('Round 1 of 2')).toBeInTheDocument();
    expect(api.start).toHaveBeenCalledWith({ category: null });
  });

  it('goes back to the picker from the results', async () => {
    const user = userEvent.setup();
    const api = fakeApi();
    await renderGame(api);
    await screen.findByText('Round 1 of 2');
    await solveRoundOne(user);
    await user.click(await screen.findByRole('button', { name: 'Next round' }));
    await user.click(bank().getByRole('button', { name: '☀️' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await user.click(await screen.findByRole('button', { name: 'See results' }));

    await user.click(await screen.findByRole('button', { name: 'Pick another category' }));
    expect(await screen.findByRole('radio', { name: /Mix/ })).toBeChecked();
  });

  it('opens and closes the rebus guide', async () => {
    const user = userEvent.setup();
    await renderGame(fakeApi());
    await screen.findByText('Round 1 of 2');

    await user.click(screen.getByRole('button', { name: 'How to Read Rebus Clues' }));
    expect(screen.getByRole('dialog', { name: 'How to Read Rebus Clues' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('plays the wrong and correct sounds, and the round music while playing', async () => {
    const user = userEvent.setup();
    const play = vi.spyOn(sound, 'play');
    const music = vi.spyOn(sound, 'setMusic');
    await renderGame(fakeApi());
    await screen.findByText('Round 1 of 2');
    expect(music).toHaveBeenLastCalledWith('round');

    await user.click(bank().getByRole('button', { name: 'S' }));
    await user.click(screen.getByRole('button', { name: 'Check Answer' }));
    await screen.findByText('Not quite. Try again.');
    expect(play).toHaveBeenCalledWith('wrong');
    expect(play).not.toHaveBeenCalledWith('correct');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await solveRoundOne(user);
    await screen.findByText('Correct! +60');
    expect(play).toHaveBeenCalledWith('correct');
    play.mockRestore();
    music.mockRestore();
  });
});

describe('lifelines', () => {
  const WALLET = { coins: 100, dailyLogin: { amount: 10, claimedToday: true }, prices: { firstTile: 30, eliminate: 15, streakFreeze: 100 } };
  const withCoins = (lifeline) => ({ ...fakeApi(), wallet: vi.fn().mockResolvedValue(WALLET), lifeline });
  const balance = () => screen.getByRole('region', { name: 'Lifelines' });

  afterEach(() => setToken(null));

  it('puts the first tile in place, locked, and shows the new balance', async () => {
    setToken('tok');
    const lifeline = vi.fn().mockResolvedValue({ tileId: 'w', eliminated: [], coins: 70 });
    const user = userEvent.setup();
    await renderGame(withCoins(lifeline));

    await user.click(await screen.findByRole('button', { name: /First tile for 30 coins/ }));

    expect(lifeline).toHaveBeenCalledWith('G1', 1, 'first_tile', 30);
    expect(answer().getByRole('button', { name: 'Locked in: W' })).toBeDisabled();
    expect(within(balance()).getByText(/70/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'First tile used' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Clear/ }));
    expect(answer().getByRole('button', { name: 'Locked in: W' })).toBeInTheDocument();
  });

  it('greys out a removed decoy, then has none left', async () => {
    setToken('tok');
    const lifeline = vi.fn().mockResolvedValue({ tileId: 's', eliminated: ['s'], coins: 85 });
    const user = userEvent.setup();
    await renderGame(withCoins(lifeline));

    await user.click(await screen.findByRole('button', { name: /Remove a decoy for 15 coins/ }));

    expect(bank().getByRole('button', { name: 'S' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'No decoys left' })).toBeDisabled();
  });

  it('shows a changed price without charging, ready to buy at the new one', async () => {
    setToken('tok');
    const lifeline = vi.fn().mockRejectedValue(new ApiError('changed', 409, undefined, 'price_changed', { price: 20 }));
    const user = userEvent.setup();
    await renderGame(withCoins(lifeline));

    await user.click(await screen.findByRole('button', { name: /Remove a decoy for 15 coins/ }));

    expect(screen.getByRole('status')).toHaveTextContent('The price is now 20 coins. Tap again to buy.');
    expect(screen.getByRole('button', { name: /Remove a decoy for 20 coins/ })).toBeEnabled();
  });

  it('asks signed-out players to sign up for coins', async () => {
    const api = withCoins(vi.fn());
    await renderGame(api);

    expect(await screen.findByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
    expect(api.wallet).not.toHaveBeenCalled();
  });
});
