import { parseRule } from '../game/rules';

/** A one-glance reminder of the rules that appear in this round's tiles. */
export default function RulesStrip({ round }) {
  let swap = false;
  let drop = false;
  for (const t of round.tiles) {
    const kind = parseRule(t.rule)?.type;
    const d = String(t.display);
    if (kind === 'swap' || (t.type === 'letter' && /^[A-Z]=[A-Z]$/.test(d))) swap = true;
    if (kind === 'drop' || (t.type === 'letter' && /^'+$/.test(d))) drop = true;
  }

  return (
    <section className="panel rules" aria-label="Rules for this round">
      <p>
        {round.mode === 'sentence'
          ? 'Build one true sentence. Pictures stand for words.'
          : 'Put the tiles in order to spell one word.'}
      </p>
      {swap && (
        <p>
          <b>X=N</b> swap: take the word, replace X with N (📦 BOX gives BON)
        </p>
      )}
      {drop && (
        <p>
          <b>&apos;</b> before drops the first letter, <b>&apos;</b> after drops the last
        </p>
      )}
    </section>
  );
}
