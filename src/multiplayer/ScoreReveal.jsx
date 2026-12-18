import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Avatar from '../components/Avatar';
import { standings } from './roomReducer';
import { fmt } from '../ui/look';
import { prefersReducedMotion, useCountUp } from '../ui/motion';

const REVEAL_AFTER_MS = 700;
const MOVE_MS = 800;

function Score({ from, to, active }) {
  return <span className="board__score">{fmt(useCountUp(from, to, { active, duration: MOVE_MS }))}</span>;
}

/**
 * The scoreboard after a round, animated: rows first stand in the order they
 * had before this round, then slide to their new places while totals count up
 * and "+points" pops in. With reduced motion it shows the final board at once.
 */
export default function ScoreReveal({ players, gained, meId, top = 7 }) {
  const reduced = prefersReducedMotion();
  const [revealed, setRevealed] = useState(reduced);

  useEffect(() => {
    if (reduced) return undefined;
    const timer = setTimeout(() => setRevealed(true), REVEAL_AFTER_MS);
    return () => clearTimeout(timer);
  }, [reduced]);

  const pointsOf = (id) => gained.get(id)?.points ?? 0;
  const before = players.map((p) => ({ ...p, score: Math.max(0, p.score - pointsOf(p.id)) }));
  const beforeById = new Map(before.map((p) => [p.id, p.score]));
  const ranked = standings(revealed ? players : before);
  const shown = ranked.slice(0, top);
  const me = ranked.find((p) => p.id === meId);
  if (me && !shown.includes(me)) shown.push(me);

  // FLIP: when the order changes, slide each row from its old spot to its new one.
  // Tops are measured inside the list, so content appearing above the board
  // (the host's answer card) doesn't count as a move.
  const list = useRef(null);
  const rows = useRef(new Map());
  const lastTops = useRef(new Map());
  useLayoutEffect(() => {
    const tops = new Map();
    const origin = list.current?.getBoundingClientRect().top ?? 0;
    rows.current.forEach((el, id) => el && tops.set(id, el.getBoundingClientRect().top - origin));
    if (!reduced) {
      tops.forEach((topNow, id) => {
        const was = lastTops.current.get(id);
        const el = rows.current.get(id);
        if (was != null && was !== topNow && typeof el?.animate === 'function') {
          el.animate([{ transform: `translateY(${was - topNow}px)` }, { transform: 'translateY(0)' }], {
            duration: MOVE_MS,
            easing: 'cubic-bezier(.2,.8,.2,1)',
          });
        }
      });
    }
    lastTops.current = tops;
  }, [revealed, reduced]);

  return (
    <section aria-label="Live scoreboard">
      <ol ref={list} className={`board board--reveal${revealed ? ' is-revealed' : ''}`}>
        {shown.map((p, i) => {
          const pts = pointsOf(p.id);
          return (
            <li
              key={p.id}
              ref={(el) => rows.current.set(p.id, el)}
              className={p.id === meId ? 'is-me' : undefined}
              style={{ '--i': i }}
            >
              <span className={`rank${p.rank <= 3 ? ` rank--${p.rank}` : ''}`}>{p.rank}</span>
              <Avatar id={p.id} name={p.name} />
              <span className="board__name">
                {p.name}
                {p.id === meId && ' (you)'}
              </span>
              <span className={`board__delta${pts ? '' : ' board__delta--zero'}`}>+{pts}</span>
              <Score from={beforeById.get(p.id) ?? p.score} to={p.score} active={revealed} />
            </li>
          );
        })}
      </ol>
      {ranked.length > top && (
        <p className="note" style={{ marginTop: 10 }}>
          Showing top {top} of {ranked.length}
        </p>
      )}
    </section>
  );
}
