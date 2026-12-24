import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';
import { getToken, setToken } from '../api/token';
import { ApiError } from '../api/client';
import * as authApi from '../api/auth';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => setToken(null));

describe('auth flow', () => {
  it('the PIN join screen has a host login that leads home', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValue({ token: 'tok-1', user: { id: 1, name: 'Ann' } });
    renderApp('/join');

    expect(await screen.findByRole('heading', { name: 'Join a game' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'ann@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Hi, Ann')).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith('ann@example.com', 'secret', null);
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
    expect(await screen.findByRole('heading', { level: 1, name: 'Guess the picture. Beat your friends.' })).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it('logs out', async () => {
    const user = userEvent.setup();
    setToken('saved');
    authApi.fetchMe.mockResolvedValue({ id: 1, name: 'Ann' });
    authApi.logout.mockResolvedValue();
    renderApp('/');
    // Log out lives in the settings panel of Home's header.
    await screen.findByText('Hi, Ann');
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Guess the picture. Beat your friends.' })).toBeInTheDocument();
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
    expect(await screen.findByText('Hi, Quiz')).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith('admin@example.com', 'password', 'guest-tok');
    expect(getToken()).toBe('tok-admin');
  });

  it('signs up from a guest session, sending the guest token, and checks the form first', async () => {
    const user = userEvent.setup();
    setToken('guest-tok');
    authApi.fetchMe.mockResolvedValue({ id: 12, name: 'Sam', is_guest: true });
    authApi.register.mockResolvedValue({
      token: 'acc-tok',
      user: { id: 12, name: 'Sam', email: 's@x.y', is_admin: false, is_guest: false },
      guest: { upgraded: true },
    });
    renderApp('/signup');

    expect(await screen.findByLabelText('Display name')).toHaveValue('Sam');
    expect(screen.getByText(/guest scores come with you/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 's@x.y');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Password'), 'enough');
    await user.type(screen.getByLabelText('Confirm password'), 'shortenough');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(authApi.register).toHaveBeenCalledWith(
      { name: 'Sam', email: 's@x.y', password: 'shortenough', passwordConfirmation: 'shortenough' },
      'guest-tok',
    );
    expect(await screen.findByText('Hi, Sam')).toBeInTheDocument();
    expect(getToken()).toBe('acc-tok');
  });

  it('shows the email-taken error with a way to log in instead', async () => {
    const user = userEvent.setup();
    const msg = 'An account with this email already exists. Please log in.';
    authApi.register.mockRejectedValue(new ApiError('Invalid.', 422, { email: [msg] }));
    renderApp('/signup');
    await user.type(await screen.findByLabelText('Display name'), 'Ann');
    await user.type(screen.getByLabelText('Email'), 'a@b.c');
    await user.type(screen.getByLabelText('Password'), 'password1');
    await user.type(screen.getByLabelText('Confirm password'), 'password1');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(msg)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('link', { name: 'Log in instead' })).toBeInTheDocument();
    // No guest session: no token sent
    expect(authApi.register).toHaveBeenCalledWith(expect.any(Object), null);
  });
});
