import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { prefersReducedMotion, useCountUp } from '../ui/motion';
import { fmt } from '../ui/look';
import { GUEST_XP_PROMPT, levelProgress } from './xp';
import { useSoundCue } from '../sound/useSound';

const PARTS = [
  ['correct', 'Correct answer'],
  ['speed', 'Speed bonus'],
  ['streak', 'Streak'],
  ['finished', 'Finished the game'],
  ['fever', '🔥 Fever'],
  ['boss', '👹 Boss round'],
];

/**
 * The level bar, filling from `from` to `to` (0..1) once shown.
 * With reduced motion it is drawn at `to` straight away.
 */
export function LevelBar({ level, into, forNext, from = null, label, rankTitle = null, nextRank = null }) {
  const to = levelProgress({ into, forNext }) ?? 0;
  const [shown, setShown] = useState(() => (prefersReducedMotion() || from == null ? to : from));

  useEffect(() => {
    if (shown === to) return undefined;
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(to)));
    return () => cancelAnimationFrame(frame);
  }, [to, shown]);

  return (
    <div className="xp-level">
      <div className="xp-level__row">
        <span className="xp-level__badge">Level {level}</span>
        {rankTitle && <span className="xp-level__rank">{rankTitle}</span>}
        {forNext != null && into != null && (
          <span className="xp-level__left">
            {fmt(into)} / {fmt(forNext)} ⭐
          </span>
        )}
      </div>
      <div
        className="xp-bar"
        role="progressbar"
        aria-label={label ?? `Progress to level ${level + 1}`}
        aria-valuemin={0}
        aria-valuemax={forNext ?? 0}
        aria-valuenow={into ?? 0}
      >
        <span className="xp-bar__fill" style={{ transform: `scaleX(${shown})` }} />
      </div>
      {nextRank && (
        <p className="xp-level__next">
          {nextRank.title} at level {nextRank.level}
        </p>
      )}
    </div>
  );
}

/** "New rank: Sharp!", popping in over the card, then fading after a few seconds. */
export function RankToast({ title }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShown(false), 4000);
    return () => clearTimeout(id);
  }, []);
  if (!shown) return null;
  return (
    <p className="rank-toast" role="status">
      <span aria-hidden="true">🏅 </span>New rank: <b>{title}</b>!
    </p>
  );
}

/**
 * XP the current player earned this round (`scope` "round") or this game ("game").
 * Guests earn none: they see the server's sign-up message instead (`from` = where to come back to).
 */
export default function XpCard({ entry, scope = 'round', from = null }) {
  if (!entry) return null;
  if (!entry.eligible) {
    return (
      <section className="card xp-card xp-card--guest" aria-label="Stars">
        <p className="xp-card__guest">
          <span aria-hidden="true">⭐ </span>
          {entry.message ?? GUEST_XP_PROMPT}
        </p>
        <Link className="btn btn--green btn--small" to="/signup" state={from ? { from } : undefined}>
          Sign up
        </Link>
      </section>
    );
  }
  return <EarnedXp entry={entry} scope={scope} />;
}

function EarnedXp({ entry, scope }) {
  // With the "Level up!" badge, which pops in at 0.9 s.
  useSoundCue('levelUp', entry.levelUp, 900);
  const earned = useCountUp(0, entry.earned, { duration: 900 });
  const parts = entry.breakdown ? PARTS.filter(([key]) => entry.breakdown[key] > 0) : [];
  // The bar starts where it stood before this XP, or empty after a level-up.
  const before = entry.levelUp || entry.into == null || !entry.forNext ? 0 : Math.max(0, entry.into - entry.earned) / entry.forNext;

  return (
    <section className="card xp-card" aria-label={scope === 'game' ? 'Stars this game' : 'Stars this round'}>
      <div className="xp-card__head">
        <p className="xp-card__earned">
          <span className="sr-only">You earned </span>+{fmt(earned)} <span aria-hidden="true">⭐</span>
          <span className="sr-only"> stars</span>
        </p>
        <span className="xp-card__scope">{scope === 'game' ? 'this game' : 'this round'}</span>
      </div>
      {parts.length > 0 ? (
        <ul className="xp-card__parts" aria-label="Where it came from">
          {parts.map(([key, label], i) => (
            <li key={key} style={{ '--i': i }}>
              {label} <b>+{fmt(entry.breakdown[key])}</b>
            </li>
          ))}
        </ul>
      ) : (
        entry.earned === 0 && <p className="xp-card__none">No stars this time. Solve the next one!</p>
      )}
      {entry.coins > 0 && (
        <p className="xp-card__coins">
          <span aria-hidden="true">🪙 </span>+{fmt(entry.coins)} coins{scope === 'game' ? ' from boss rounds' : ' for the boss round'}
        </p>
      )}
      {entry.levelUp && (
        <p className="xp-card__levelup" role="status">
          Level up! You&apos;re level {entry.level}
        </p>
      )}
      {entry.rankUp && entry.rankTitle && <RankToast title={entry.rankTitle} />}
      {entry.level != null && (
        <LevelBar
          level={entry.level}
          into={entry.into}
          forNext={entry.forNext}
          from={before}
          rankTitle={entry.rankTitle}
          nextRank={entry.nextRank}
        />
      )}
      {/* e.g. friendly rooms: "Friendly game: up to 100 stars a day, for your level only, not the boards." */}
      {entry.message && <p className="xp-card__note">{entry.message}</p>}
    </section>
  );
}
