import { useDemo } from './useDemo';

// Each example: picture tiles that add up to a word. A caption is a rebus rule.
// None of them is a puzzle in the game, so no answer ships in the app.
const EXAMPLES = [
  { tiles: [{ face: '🐝' }, { face: '🍃' }], answer: 'BELIEF', say: 'A bee plus a leaf reads BELIEF.' },
  { tiles: [{ face: '🔥' }, { face: '🪰' }], answer: 'FIREFLY', say: 'A fire plus a fly reads FIREFLY.' },
  { tiles: [{ face: '🌽', caption: 'C=H' }], answer: 'HORN', say: 'Corn with C swapped for H reads HORN.' },
];

// Frames: blank, first tile, plus, second tile, equals, answer (held).
const FRAMES = [250, 500, 300, 500, 350, 2400];

/** The hero's looping rebus: picture tiles pop in, then spell out the answer. */
export default function HeroRebus() {
  const { ref, frame, loop } = useDemo(FRAMES);
  const example = EXAMPLES[loop % EXAMPLES.length];
  const [first, second] = example.tiles;
  const key = (part) => `${loop}-${part}`;

  return (
    <div ref={ref} className="lp-rebus">
      <p className="sr-only">Example puzzle: {EXAMPLES[0].say}</p>
      <div className="lp-rebus__sum" aria-hidden="true">
        {frame >= 1 && <RebusTile key={key('a')} tile={first} color={0} />}
        {second && frame >= 2 && (
          <span key={key('plus')} className="lp-rebus__op lp-pop">
            +
          </span>
        )}
        {second && frame >= 3 && <RebusTile key={key('b')} tile={second} color={1} />}
        {frame >= 4 && (
          <span key={key('eq')} className="lp-rebus__op lp-pop">
            =
          </span>
        )}
      </div>
      <div className="lp-rebus__answer" aria-hidden="true">
        {frame >= 5 && (
          <span key={key('word')} className="lp-word">
            {[...example.answer].map((letter, i) => (
              <span key={i} className="lp-word__letter" style={{ '--i': i }}>
                {letter}
              </span>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

function RebusTile({ tile, color }) {
  return (
    <span className={`tile tile--object tile--c${color} lp-drop lp-rebus__tile`}>
      <span className="tile__face">{tile.face}</span>
      {tile.caption && <span className="tile__caption">{tile.caption}</span>}
    </span>
  );
}
