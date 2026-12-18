import Avatar from '../components/Avatar';
import { standings } from './roomReducer';
import { fmt } from '../ui/look';

/**
 * Ranked scoreboard rows: rank badge, avatar, name, optional "+points this
 * round", total. Shows the top `top`, plus my row if I'm further down.
 */
export default function Board({ players, meId, gained, solvedIds, top = 7, label = 'Live scoreboard' }) {
  const ranked = standings(players);
  const shown = ranked.slice(0, top);
  const me = ranked.find((p) => p.id === meId);
  if (me && !shown.includes(me)) shown.push(me);

  return (
    <section aria-label={label}>
      {ranked.length === 0 ? (
        <p className="screen-message">No players yet.</p>
      ) : (
        <ol className="board">
          {shown.map((p) => {
            const pts = gained?.get(p.id)?.points ?? 0;
            return (
              <li key={p.id} className={p.id === meId ? 'is-me' : undefined}>
                <span className={`rank${p.rank <= 3 ? ` rank--${p.rank}` : ''}`}>{p.rank}</span>
                <Avatar id={p.id} name={p.name} />
                <span className="board__name">
                  {p.name}
                  {p.id === meId && ' (you)'}
                </span>
                {solvedIds?.includes(p.id) && (
                  <span className="board__solved" aria-label="solved">
                    ✓
                  </span>
                )}
                {gained && <span className={`board__delta${pts ? '' : ' board__delta--zero'}`}>+{pts}</span>}
                <span className="board__score">{fmt(p.score)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {ranked.length > top && (
        <p className="note" style={{ marginTop: 10 }}>
          Showing top {top} of {ranked.length}
        </p>
      )}
    </section>
  );
}
