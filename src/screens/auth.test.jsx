import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { getToken, setToken } from '../api/token';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({ login: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => setToken(null));

describe('auth flow', () => {
  it('shows signed-out users the PIN join screen, with a host login that leads home', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({ token: 'tok-1', user: { id: 1, name: 'Ann' } });
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Host login' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'ann@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith('ann@example.com', 'secret');
    expect(getToken()).toBe('tok-1');
    expect(localStorage.getItem('rebus.token')).toBe('tok-1');
  });

  it('shows server validation errors', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValue(
      new ApiError('These credentials do not match our records.', 422, { email: ['These credentials do not match our records.'] }),
    );
    renderApp('/login');
    await user.type(screen.getByLabelText('Email'), 'a@b.c');
    await user.type(screen.getByLabelText('Password'), 'x');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('These credentials do not match our records.');
  });

  it('restores a saved session, and drops it if the token is rejected', async () => {
    setToken('saved');
    authApi.fetchMe.mockResolvedValueOnce({ id: 1, name: 'Ann' });
    const { unmount } = renderApp('/');
    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    unmount();

    authApi.fetchMe.mockRejectedValueOnce(new ApiError('Unauthenticated.', 401));
    renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it('logs out', async () => {
    const user = userEvent.setup();
    setToken('saved');
    authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
    authApi.logout.mockResolvedValue();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it('a guest can still open the login page and log in as a host', async () => {
    const user = userEvent.setup();
    setToken('guest-tok');
    authApi.fetchMe.mockResolvedValue({ id: 12, name: 'Sam', is_guest: true });
    authApi.login.mockResolvedValue({ token: 'tok-admin', user: { id: 3, name: 'Quiz Master', is_admin: true } });
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'admin@example.com');
    await user.type(screen.getByLabelText('Password'), 'password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Hi, Quiz Master')).toBeInTheDocument();
    expect(getToken()).toBe('tok-admin');
  });
});
