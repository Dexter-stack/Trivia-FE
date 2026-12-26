import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { setOnline } from '../test/setup';
import { setToken } from '../api/token';
import * as authApi from '../api/auth';
import { setDeferredPromptForTest } from '../pwa/install';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));
vi.mock('../api/practice', () => ({ fetchPracticePacks: vi.fn().mockResolvedValue([]), fetchPracticePack: vi.fn() }));

describe('offline', () => {
  it('shows a banner pointing to practice, and hides it when back online', async () => {
    const user = userEvent.setup();
    renderApp('/join');
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();

    act(() => setOnline(false));
    expect(screen.getByRole('status')).toHaveTextContent("You're offline. Practice still works");
    await user.click(screen.getByRole('link', { name: 'Practice still works' }));
    expect(await screen.findByRole('heading', { name: /Offline practice/ })).toBeInTheDocument();
    expect(screen.getByText("You're offline.", { exact: false })).toHaveTextContent('Practice still works.');

    act(() => setOnline(true));
    expect(screen.queryByText(/You're offline/)).not.toBeInTheDocument();
  });

  it.each([
    ['/daily', 'The daily puzzle'],
    ['/solo', 'Solo'],
    ['/c/ABC123', 'A challenge'],
    ['/room/ABC234', 'A room'],
    ['/leaderboard', 'The leaderboard'],
  ])('says %s needs a connection instead of failing', async (path, what) => {
    setOnline(false);
    renderApp(path);

    const card = within(await screen.findByRole('alert'));
    expect(card.getByRole('heading', { name: 'This needs a connection' })).toBeInTheDocument();
    expect(card.getByText(`${what} works when you're back online. Offline practice works now.`)).toBeInTheDocument();
    expect(card.getByRole('link', { name: 'Play offline practice' })).toHaveAttribute('href', '/practice');
  });

  it('offers practice when a saved sign-in cannot be checked, and signs in once back online', async () => {
    setToken('tok');
    authApi.fetchMe.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue({ id: 1, name: 'Ann' });
    renderApp('/');

    expect(await screen.findByText('Could not reach the server.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play offline practice' })).toHaveAttribute('href', '/practice');

    act(() => setOnline(true));
    expect(await screen.findByText('Hi, Ann', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(authApi.fetchMe).toHaveBeenCalledTimes(2);
    setToken(null);
  });

  it('links to practice from Profile, one tap from Home', async () => {
    const user = userEvent.setup();
    setToken('tok');
    authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
    try {
      renderApp('/');
      await user.click(await screen.findByRole('link', { name: 'Profile' }));
      expect(await screen.findByRole('link', { name: 'Offline practice' })).toHaveAttribute('href', '/practice');
    } finally {
      setToken(null);
    }
  });
});

describe('install the app', () => {
  it('shows Install in settings when the browser offers it, and asks', async () => {
    const user = userEvent.setup();
    const prompt = { prompt: vi.fn().mockResolvedValue(undefined), userChoice: Promise.resolve({ outcome: 'accepted' }) };
    renderApp('/join');

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.queryByRole('button', { name: /Install the app/ })).not.toBeInTheDocument();

    act(() => setDeferredPromptForTest(prompt));
    await user.click(screen.getByRole('button', { name: /Install the app/ }));
    expect(prompt.prompt).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Install the app/ })).not.toBeInTheDocument();
  });

  it('tells iPhone players how to add it to the home screen', async () => {
    const user = userEvent.setup();
    const ua = vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    renderApp('/join');

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByText(/tap Share, then/)).toBeInTheDocument();
    ua.mockRestore();
  });
});
