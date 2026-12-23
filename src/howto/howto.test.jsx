import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HowToPlay, { STEPS } from './HowToPlay';
import { renderApp } from '../test/renderApp';
import { setReducedMotion } from '../test/setup';
import { howTo } from './howtoStore';

vi.mock('../api/auth', () => ({ login: vi.fn(), register: vi.fn(), googleSignIn: vi.fn(), fetchMe: vi.fn(), logout: vi.fn() }));

afterEach(() => {
  vi.useRealTimers();
  act(() => howTo.close());
});

describe('<HowToPlay />', () => {
  it('with reduced motion, shows the four steps as static cards with both game modes', () => {
    render(<HowToPlay />);
    const region = within(screen.getByRole('region', { name: 'How to play' }));
    const cards = region.getAllByRole('listitem');
    expect(cards.map((c) => c.querySelector('.htp-caption__title').textContent.trim())).toEqual(STEPS.map((s, i) => `${i + 1} ${s.title}`));
    expect(region.getByText('Rebus')).toBeInTheDocument();
    expect(region.getByText('Sentence Builder')).toBeInTheDocument();
    expect(region.queryByRole('button', { name: /Pause/ })).not.toBeInTheDocument();
  });

  it('otherwise loops through the steps, alternating the examples, and can be paused', async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    render(<HowToPlay />);
    const caption = () => document.querySelector('.htp-caption__title').textContent;
    const mode = () => document.querySelector('.htp-mode').textContent;
    // Every step is in an accessible list, whatever is on screen.
    expect(screen.getByRole('region', { name: 'How to play' })).toHaveTextContent('Top the scoreboard.');
    expect(caption()).toContain(STEPS[0].title);
    expect(mode()).toBe('Rebus');

    const tick = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
    for (let i = 0; i < 3; i += 1) await tick(2000); // past the first step
    expect(caption()).toContain(STEPS[1].title);

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pause the how to play animation' })));
    const held = caption();
    for (let i = 0; i < 5; i += 1) await tick(3000);
    expect(caption()).toBe(held);
    expect(screen.getByRole('button', { name: 'Play the how to play animation' })).toHaveAttribute('aria-pressed', 'true');

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play the how to play animation' })));
    for (let i = 0; i < 30; i += 1) await tick(1000); // a full loop and more
    expect(mode()).toBe('Sentence Builder');
  });
});

describe('header controls', () => {
  it('open "How to play" from any screen, and give focus back on close', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    const open = await screen.findByRole('button', { name: 'How to play' });
    await user.click(open);

    const dialog = screen.getByRole('dialog', { name: 'How to play' });
    expect(await within(dialog).findByRole('region', { name: 'How to play' })).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Don't show again")).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Got it' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'How to play' })).not.toBeInTheDocument();
    expect(open).toHaveFocus();
  });

  it('mute and the volume sliders are saved', async () => {
    const user = userEvent.setup();
    renderApp('/login');
    const mute = await screen.findByRole('button', { name: 'Mute sound' });
    expect(mute).toHaveAttribute('aria-pressed', 'false');
    await user.click(mute);
    expect(mute).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(localStorage.getItem('rebus.sound')).muted).toBe(true);

    const gear = screen.getByRole('button', { name: 'Sound settings' });
    await user.click(gear);
    const panel = within(screen.getByRole('dialog', { name: 'Sound settings' }));
    expect(panel.getByLabelText('Sound on')).not.toBeChecked();
    fireEvent.change(panel.getByLabelText(/Music/), { target: { value: '50' } });
    fireEvent.change(panel.getByLabelText(/Effects/), { target: { value: '30' } });
    expect(JSON.parse(localStorage.getItem('rebus.sound'))).toEqual({ muted: true, music: 0.5, effects: 0.3, vibrate: true });
    expect(panel.getByLabelText(/Music/)).toHaveAttribute('aria-valuetext', '50%');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Sound settings' })).not.toBeInTheDocument();
    expect(gear).toHaveFocus();
    // Restore the defaults for other tests in this file.
    await user.click(mute);
  });

  it('the landing page has the sound controls in its own top bar', async () => {
    renderApp('/');
    const nav = within(await screen.findByRole('navigation', { name: 'Account' }));
    expect(nav.getByRole('button', { name: 'Mute sound' })).toBeInTheDocument();
    expect(nav.queryByRole('button', { name: 'How to play' })).not.toBeInTheDocument();
    expect(document.querySelector('.topbar')).toBeNull();
  });
});
