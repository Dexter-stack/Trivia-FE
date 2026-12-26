import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAuth, useOptionalAuth } from '../auth/AuthContext';
import { sound } from '../sound/sound';
import { useSoundSettings } from '../sound/useSound';
import { howTo } from '../howto/howtoStore';
import { useInstall } from '../pwa/install';
import { isTabScreen } from './BottomNav';

const pct = (v) => Math.round(v * 100);

/** Music and effects volume, mute, and Log out when signed in. A small non-modal panel under the gear button. */
function SettingsPanel({ id, onClose, returnFocusTo }) {
  const settings = useSoundSettings();
  const auth = useOptionalAuth();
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
    <div ref={panelRef} id={id} className="sound-panel card" role="dialog" aria-label="Settings">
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
      <InstallApp />
      {auth?.user && (
        <div className="sound-panel__account">
          <p>
            Signed in as <b>{auth.user.name}</b>
            {auth.user.is_guest ? ' (guest)' : ''}
          </p>
          <button
            type="button"
            className="btn btn--small btn--panel btn--block"
            onClick={() => {
              onClose();
              auth.logout();
            }}
          >
            Log out
          </button>
        </div>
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

/**
 * How to play, mute, and sound settings: the controls in every screen's
 * header. The tab screens (Home, Leaderboard, Profile) leave mute out
 * (`mute={false}`): "Sound on" is in Settings. Games keep it in view.
 */
export function HeaderControls({ howToPlay = true, mute = true }) {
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
      {mute && (
        <button
          type="button"
          className={`topbar__btn${settings.muted ? ' is-off' : ''}`}
          onClick={() => sound.toggleMuted()}
          aria-pressed={settings.muted}
          aria-label="Mute sound"
        >
          <span aria-hidden="true">{settings.muted ? '🔇' : '🔊'}</span>
        </button>
      )}
      <button
        ref={gearRef}
        type="button"
        className="topbar__btn"
        onClick={() => setPanel((p) => !p)}
        aria-expanded={panel}
        aria-controls={panel ? panelId : undefined}
        aria-label="Settings"
      >
        <span aria-hidden="true">⚙︎</span>
      </button>
      {panel && <SettingsPanel id={panelId} onClose={closePanel} returnFocusTo={gearRef} />}
    </div>
  );
}

/**
 * The slim header above every screen. The landing page and Home show the
 * same controls in their own header instead.
 */
export default function TopBar() {
  const { pathname, search } = useLocation();
  const { status } = useAuth();
  const front = pathname === '/' && !new URLSearchParams(search).has('pin');
  // Signed out: the landing page. Signed in (accounts and guests): Home.
  if (front && (status === 'anonymous' || status === 'authed')) return null;
  const tab = isTabScreen(pathname, search);
  return (
    <header className={`topbar${pathname.startsWith('/admin') ? ' topbar--wide' : ''}${tab ? ' topbar--tab' : ''}`}>
      <HeaderControls mute={!tab} />
    </header>
  );
}

/** "Install the app" (Chrome's prompt), or how to add it on iPhone. Hidden once installed. */
function InstallApp() {
  const { canPrompt, ios, installed, install } = useInstall();
  if (installed || (!canPrompt && !ios)) return null;

  return (
    <div className="sound-panel__account">
      {canPrompt ? (
        <button type="button" className="btn btn--small btn--green btn--block" onClick={install}>
          📲 Install the app
        </button>
      ) : (
        <p>
          <b>Install the app:</b> tap Share, then <b>Add to Home Screen</b>. Practice then works offline.
        </p>
      )}
    </div>
  );
}
