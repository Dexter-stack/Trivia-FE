import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { setReducedMotion } from '../test/setup';
import { setToken } from '../api/token';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

afterEach(() => {
  setToken(null);
  vi.useRealTimers();
});

const hero = () => within(screen.getByRole('region', { name: /Guess the picture/ }));

describe('landing page', () => {
  it('greets signed-out visitors with the hero, the steps, both modes and the features', async () => {
    renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Guess the picture. Beat your friends.' })).toBeInTheDocument();
    for (const name of ['How it works', 'Two ways to play', 'Made for game night', 'Ready to play?']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    const steps = within(screen.getByRole('region', { name: 'How it works' })).getAllByRole('heading', { level: 3 });
    expect(steps.map((h) => h.textContent)).toEqual(['Step 1: Join', 'Step 2: Race', 'Step 3: Score', 'Step 4: Win']);
    expect(screen.getByRole('heading', { name: 'Rebus' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sentence Builder' })).toBeInTheDocument();

    // Unreleased features are marked; the live ones are not.
    const features = within(screen.getByRole('region', { name: 'Made for game night' })).getAllByRole('listitem');
    const soon = features.filter((li) => within(li).queryByText('Coming soon')).map((li) => within(li).getByRole('heading').textContent);
    expect(soon).toEqual(['Daily puzzle', 'XP and levels']);

    // Reduced motion: each demo shows its finished frame, without timers.
    expect(document.querySelector('.lp-word')).toHaveTextContent('BELIEF');
    expect(document.querySelectorAll('.lp-lobby li')).toHaveLength(4);
    expect(document.querySelector('.lp-join')).toHaveTextContent('Lobby · 4 of 20');
    expect(document.querySelector('.lp-verdict')).toHaveTextContent('Correct!');
    expect(document.querySelectorAll('.lp-podium__spot')).toHaveLength(3);
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('"Play now as guest" opens the PIN and name join form', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(hero().getByRole('link', { name: 'Play now as guest' }));

    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(screen.getByLabelText('Game PIN')).toHaveValue('');
    expect(screen.getByLabelText('Your name')).toBeInTheDocument();
  });

  it('"Sign up" opens the sign-up form', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(hero().getByRole('link', { name: 'Sign up' }));
    expect(await screen.findByRole('heading', { name: 'Sign up' })).toBeInTheDocument();
  });

  it('a room link with a PIN still goes straight to the join form', async () => {
    renderApp('/?pin=ABC234');
    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(screen.getByLabelText('Game PIN')).toHaveValue('ABC234');
    expect(screen.queryByRole('heading', { level: 1, name: /Guess the picture/ })).not.toBeInTheDocument();
  });

  it('signed-in members skip the landing page, and /join sends them home', async () => {
    setToken('saved');
    authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
    renderApp('/join');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Guess the picture/ })).not.toBeInTheDocument();
  });

  it('with motion allowed, the hero rebus builds up and spells its answer', async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(document.querySelector('.lp-word')).toBeNull();

    // One frame per act: React re-renders, and starts the next frame's timer, when each act ends.
    // Frames before the answer last at most 500 ms; the answer then stays up for 2.4 s.
    for (let i = 0; i < 6; i += 1) {
      await act(() => vi.advanceTimersByTimeAsync(500));
    }
    expect(document.querySelector('.lp-word')).toHaveTextContent('BELIEF');
  });
});
