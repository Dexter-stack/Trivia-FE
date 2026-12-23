import { useState } from 'react';
import { prefersReducedMotion } from '../ui/motion';
import { useInView, useTimeline } from '../landing/useDemo';
import './howto.css';

export const STEPS = [
  { title: 'A picture puzzle appears', detail: 'Everyone gets the same emoji clue at the same moment.' },
  { title: 'Build your answer fast', detail: 'Tap the tiles into the answer bar in order, then Check.' },
  { title: 'Faster answers and streaks earn more points', detail: '60 points a puzzle, a speed bonus, and more for a streak.' },
  { title: 'Top the scoreboard', detail: 'The board reshuffles after every round. Finish first to win.' },
];

// The two game modes, taken in turns on each loop.
const EXAMPLES = [
  {
    mode: 'Rebus',
    badge: 'Target Word',
    category: 'Feelings',
    tiles: [
      { id: 'bee', face: '🐝', type: 'object' },
      { id: 'leaf', face: '🍃', type: 'object' },
    ],
    answer: 'BELIEF',
  },
  {
    mode: 'Sentence Builder',
    badge: 'Complete Sentence',
    category: 'Sayings',
    tiles: [
      { id: 'every', face: 'Every', type: 'word' },
      { id: 'dog', face: '🐶', type: 'object' },
      { id: 'has', face: 'has', type: 'word' },
      { id: 'its', face: 'its', type: 'word' },
      { id: 'day', face: 'day', type: 'word' },
    ],
    answer: 'Every dog has its day',
  },
];

// Frames: [step, sub-frame, ms]. Step 2 has room for 5 tiles; the rebus just holds.
const FRAMES = [
  [0, 0, 350],
  [0, 1, 2000],
  [1, 0, 500],
  [1, 1, 380],
  [1, 2, 380],
  [1, 3, 380],
  [1, 4, 380],
  [1, 5, 380],
  [1, 6, 1500],
  [2, 0, 400],
  [2, 1, 700],
  [2, 2, 700],
  [2, 3, 1500],
  [3, 0, 900],
  [3, 1, 2200],
];
const DURATIONS = FRAMES.map(([, , ms]) => ms);
const LAST_SUB = [1, 6, 3, 1];

/**
 * "How to play": a short looping walkthrough of the four steps, alternating a
 * Rebus and a Sentence Builder example. Plays only while on screen and can be
 * paused; with reduced motion it is four static step cards instead.
 */
export default function HowToPlay({ className = '' }) {
  if (prefersReducedMotion()) return <StaticSteps className={className} />;
  return <Walkthrough className={className} />;
}

function Walkthrough({ className }) {
  const view = useInView({ threshold: 0.2 });
  const [paused, setPaused] = useState(false);
  const { frame, loop } = useTimeline(DURATIONS, view.inView && !paused);
  const [step, sub] = FRAMES[frame];
  const example = EXAMPLES[loop % EXAMPLES.length];

  return (
    <section ref={view.ref} className={`htp ${className}`} aria-label="How to play">
      <ol className="sr-only">
        {STEPS.map((s) => (
          <li key={s.title}>
            {s.title}. {s.detail}
          </li>
        ))}
      </ol>
      <ol className="htp-dots" aria-hidden="true">
        {STEPS.map((s, i) => (
          <li key={s.title} className={i === step ? 'is-on' : i < step ? 'is-done' : undefined}>
            {i + 1}
          </li>
        ))}
      </ol>
      <div className="htp-stage" aria-hidden="true">
        <span className="htp-mode">{example.mode}</span>
        <StepScene key={`${loop}-${step}`} step={step} sub={sub} example={example} />
      </div>
      <div className="htp-caption" aria-hidden="true">
        <p className="htp-caption__title">
          <span className="htp-caption__num">{step + 1}</span> {STEPS[step].title}
        </p>
        <p className="htp-caption__detail">{STEPS[step].detail}</p>
      </div>
      <button
        type="button"
        className="htp-pause"
        aria-pressed={paused}
        aria-label={paused ? 'Play the how to play animation' : 'Pause the how to play animation'}
        onClick={() => setPaused((p) => !p)}
      >
        <span aria-hidden="true">{paused ? '▶' : '❚❚'}</span>
      </button>
    </section>
  );
}

function StaticSteps({ className }) {
  return (
    <section className={`htp htp--static ${className}`} aria-label="How to play">
      <ol className="htp-cards">
        {STEPS.map((s, i) => (
          <li key={s.title} className="htp-card">
            <p className="htp-caption__title">
              <span className="htp-caption__num" aria-hidden="true">
                {i + 1}
              </span>{' '}
              {s.title}
            </p>
            <p className="htp-caption__detail">{s.detail}</p>
            <div className="htp-card__scene" aria-hidden="true">
              {i === 1 ? (
                <>
                  <StepScene step={1} sub={LAST_SUB[1]} example={EXAMPLES[0]} />
                  <StepScene step={1} sub={LAST_SUB[1]} example={EXAMPLES[1]} />
                </>
              ) : (
                <StepScene step={i} sub={LAST_SUB[i]} example={EXAMPLES[i === 0 ? 0 : 1]} />
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="htp-modes">
        <b>Rebus</b>: read the emoji into one word (🐝 + 🍃 = BELIEF). <b>Sentence Builder</b>: put the tiles in order to
        finish a saying (“Every dog has its day”).
      </p>
    </section>
  );
}

function MiniTile({ tile, className = '', style }) {
  return (
    <span className={`tile tile--${tile.type} htp-tile ${className}`} style={style}>
      <span className="tile__face">{tile.face}</span>
    </span>
  );
}

function StepScene({ step, sub, example }) {
  if (step === 0) {
    return (
      <div className="htp-scene">
        <div className="htp-meta">
          <span className="htp-badge">{example.badge}</span>
          <span className="htp-cat">{example.category}</span>
        </div>
        <div className="htp-row">
          {sub >= 1 && example.tiles.map((t, i) => <MiniTile key={t.id} tile={t} className="htp-drop" style={{ '--i': i }} />)}
        </div>
      </div>
    );
  }

  if (step === 1) {
    const placed = Math.min(sub, example.tiles.length);
    const done = sub >= LAST_SUB[1];
    return (
      <div className="htp-scene">
        <div className={`htp-bar${done ? ' is-solved' : ''}`}>
          {example.tiles.slice(0, placed).map((t) => (
            <MiniTile key={t.id} tile={t} className="htp-hop" />
          ))}
          {!done && <span className="htp-caret" />}
        </div>
        <div className="htp-row htp-row--bank">
          {example.tiles.map((t, i) => (
            <MiniTile key={t.id} tile={t} className={i < placed ? 'is-used' : ''} />
          ))}
        </div>
        <p className={`htp-answer${done ? ' is-shown' : ''}`}>{done ? `${example.answer} ✓` : '\u00a0'}</p>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="htp-scene htp-scene--points">
        {sub >= 1 && <span className="htp-gain htp-gain--points">+60</span>}
        {sub >= 2 && <span className="htp-gain htp-gain--speed">+24 speed bonus</span>}
        {sub >= 3 && <span className="htp-gain htp-gain--streak">🔥 3 in a row</span>}
      </div>
    );
  }

  const moved = sub >= 1;
  const rows = [
    { id: 'mia', name: 'Mia', score: moved ? 380 : 360, rank: moved ? 1 : 0 },
    { id: 'you', name: 'You', score: moved ? 420 : 240, rank: moved ? 0 : 2 },
    { id: 'leo', name: 'Leo', score: moved ? 300 : 280, rank: moved ? 2 : 1 },
  ];
  return (
    <div className="htp-scene">
      <ol className="htp-board">
        {rows.map((r) => (
          <li
            key={r.id}
            className={`htp-board__row${r.id === 'you' ? ' is-me' : ''}`}
            style={{ transform: `translateY(${r.rank * 32}px)` }}
          >
            <span className="htp-board__rank">{r.rank + 1}</span>
            <span className="htp-board__name">
              {r.name}
              {r.id === 'you' && moved && ' 👑'}
            </span>
            <span className="htp-board__score">{r.score}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
