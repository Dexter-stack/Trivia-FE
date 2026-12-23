import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { sound } from '../sound/sound';
import { useSoundSettings } from '../sound/useSound';
import { howTo } from '../howto/howtoStore';

const pct = (v) => Math.round(v * 100);

/** Music and effects volume, plus mute. A small non-modal panel under the gear button. */
function SoundSettings({ id, onClose, returnFocusTo }) {
  const settings = useSoundSettings();
  const panelRef = useRef(null);

  useEffect(() => {
    panelRef.current?.querySelector('input')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
        returnFocusTo.current?.focus();
      }
    };
    const onDown = (e) => {
      if (!panelRef.current?.contains(e.target) && !returnFocusTo.current?.contains(e.target)) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose, returnFocusTo]);

  return (
    <div ref={panelRef} id={id} className="sound-panel card" role="dialog" aria-label="Sound settings">
      <h2 className="sound-panel__title">Sound</h2>
      <label className="sound-panel__check">
        <input type="checkbox" checked={!settings.muted} onChange={(e) => sound.setMuted(!e.target.checked)} />
        Sound on
      </label>
      <label className="sound-panel__slider">
        <span>
          Music <b>{pct(settings.music)}%</b>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={pct(settings.music)}
          aria-valuetext={`${pct(settings.music)}%`}
          onChange={(e) => sound.setMusicVolume(Number(e.target.value) / 100)}
        />
      </label>
      <label className="sound-panel__slider">
        <span>
          Effects <b>{pct(settings.effects)}%</b>
        </span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={pct(settings.effects)}
          aria-valuetext={`${pct(settings.effects)}%`}
          onChange={(e) => sound.setEffectsVolume(Number(e.target.value) / 100)}
          // A sample at the new volume once the slider is let go.
          onPointerUp={() => sound.play('correct')}
          onKeyUp={() => sound.play('click')}
        />
      </label>
      {sound.canVibrate && (
        <label className="sound-panel__check">
          <input type="checkbox" checked={settings.vibrate} onChange={(e) => sound.setVibrate(e.target.checked)} />
          Vibration
        </label>
      )}
      <button
        type="button"
        className="btn btn--small btn--block"
        onClick={() => {
          onClose();
          returnFocusTo.current?.focus();
        }}
      >
        Done
      </button>
    </div>
  );
}

/** How to play, mute, and sound settings: the controls in every screen's header. */
export function HeaderControls({ howToPlay = true }) {
  const settings = useSoundSettings();
  const [panel, setPanel] = useState(false);
  const closePanel = useCallback(() => setPanel(false), []);
  const gearRef = useRef(null);
  const panelId = useId();

  return (
    <div className="topbar__controls">
      {howToPlay && (
        <button type="button" className="topbar__btn" onClick={() => howTo.open()} aria-label="How to play">
          <span aria-hidden="true">?</span>
        </button>
      )}
      <button
        type="button"
        className={`topbar__btn${settings.muted ? ' is-off' : ''}`}
        onClick={() => sound.toggleMuted()}
        aria-pressed={settings.muted}
        aria-label="Mute sound"
      >
        <span aria-hidden="true">{settings.muted ? '🔇' : '🔊'}</span>
      </button>
      <button
        ref={gearRef}
        type="button"
        className="topbar__btn"
        onClick={() => setPanel((p) => !p)}
        aria-expanded={panel}
        aria-controls={panel ? panelId : undefined}
        aria-label="Sound settings"
      >
        <span aria-hidden="true">⚙︎</span>
      </button>
      {panel && <SoundSettings id={panelId} onClose={closePanel} returnFocusTo={gearRef} />}
    </div>
  );
}

/**
 * The slim header above every screen. The landing page shows the same
 * controls in its own top bar instead.
 */
export default function TopBar() {
  const { pathname, search } = useLocation();
  const { status } = useAuth();
  const landing = pathname === '/' && status === 'anonymous' && !new URLSearchParams(search).has('pin');
  if (landing) return null;
  return (
    <header className={`topbar${pathname.startsWith('/admin') ? ' topbar--wide' : ''}`}>
      <HeaderControls />
    </header>
  );
}
