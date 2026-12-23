import { useDemo } from './useDemo';

// Rebus: CORN, then the C=H rule swaps the first letter to make HORN.
// Demo examples are never puzzles in the game, so no answer ships in the app.
const REBUS_FRAMES = [1300, 2000];

export function RebusModeDemo() {
  const { ref, frame, loop } = useDemo(REBUS_FRAMES);
  const swapped = frame === 1;
  return (
    <div ref={ref} className="lp-demo lp-mode" aria-hidden="true">
      <span className="tile tile--object tile--c3 lp-mode__tile">
        <span className="tile__face">🌽</span>
        <span className="tile__caption">C=H</span>
      </span>
      <span className="lp-mode__word">
        <span key={`${loop}-${swapped}`} className={`lp-mode__swap${swapped ? ' is-swapped lp-flip' : ''}`}>
          {swapped ? 'H' : 'C'}
        </span>
        ORN
      </span>
    </div>
  );
}

// Sentence Builder: tiles hop from the bank into the answer bar in order.
const SENTENCE = [
  { id: 'every', face: 'Every', type: 'word' },
  { id: 'dog', face: '🐶', type: 'object' },
  { id: 'has', face: 'has', type: 'word' },
  { id: 'its', face: 'its', type: 'word' },
  { id: 'day', face: 'day', type: 'word' },
];
const BANK = ['its', 'dog', 'day', 'every', 'has'];
const SENTENCE_FRAMES = [700, 420, 420, 420, 420, 420, 2000];

export function SentenceModeDemo() {
  const { ref, frame, loop } = useDemo(SENTENCE_FRAMES);
  const placed = Math.min(frame, SENTENCE.length);
  const used = new Set(SENTENCE.slice(0, placed).map((t) => t.id));
  const done = placed === SENTENCE.length;

  return (
    <div ref={ref} className="lp-demo lp-mode lp-mode--sentence" aria-hidden="true">
      <div className={`lp-sentence${done ? ' is-solved' : ''}`}>
        {SENTENCE.slice(0, placed).map((t) => (
          <SentenceTile key={`${loop}-${t.id}`} tile={t} className="lp-hop" />
        ))}
        {done && <span className="lp-sentence__tick lp-pop">✓</span>}
      </div>
      <div className="lp-sentence__bank">
        {BANK.map((id) => {
          const tile = SENTENCE.find((t) => t.id === id);
          return <SentenceTile key={id} tile={tile} className={used.has(id) ? 'is-used' : ''} />;
        })}
      </div>
    </div>
  );
}

function SentenceTile({ tile, className = '' }) {
  return (
    <span className={`tile tile--${tile.type} lp-mini-tile ${className}`}>
      <span className="tile__face">{tile.face}</span>
    </span>
  );
}
