import Avatar from '../components/Avatar';
import Confetti from '../components/Confetti';
import { useCountUp } from '../ui/motion';
import { useDemo } from './useDemo';

// Every demo is decoration (aria-hidden): the step's text says what it shows.
// Each one's last frame is its finished picture, shown as-is with reduced motion.

const PIN = 'ABC234';
const FRIENDS = [
  { id: 'sam', name: 'Sam' },
  { id: 'ana', name: 'Ana' },
  { id: 'leo', name: 'Leo' },
  { id: 'mia', name: 'Mia' },
];

// Join: pause, type 6 characters, press Join, 4 players pop in, hold.
const JOIN_FRAMES = [600, 170, 170, 170, 170, 170, 170, 450, 380, 380, 380, 380, 1800];
const TYPED = 6;
const JOINED = 7;

export function JoinDemo() {
  const { ref, frame, loop } = useDemo(JOIN_FRAMES);
  const typed = Math.min(frame, TYPED);
  const players = Math.min(FRIENDS.length, Math.max(0, frame - JOINED));

  return (
    <div ref={ref} className="lp-demo lp-join" aria-hidden="true">
      <span className="lp-demo__label">Game PIN</span>
      <div className="lp-pin">
        {[...PIN].map((ch, i) => (
          <span key={i} className={`lp-pin__box${i === typed && frame < JOINED ? ' is-caret' : ''}`}>
            {i < typed && (
              <span key={loop} className="lp-pop">
                {ch}
              </span>
            )}
          </span>
        ))}
      </div>
      <span className={`lp-demo__btn${frame === JOINED ? ' is-pressed' : ''}`}>Join</span>
      <span className="lp-demo__label">Lobby · {players} of 20</span>
      <ul className="lp-lobby">
        {FRIENDS.slice(0, players).map((p) => (
          <li key={`${loop}-${p.id}`} className="lp-pop">
            <Avatar id={p.id} name={p.name} />
            {p.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Race: puzzle pops in, 6 letters are typed, then "Correct!" holds.
const RACE_FRAMES = [700, 260, 260, 260, 260, 260, 260, 1700];
const RACE_ANSWER = 'BELIEF';
const RACE_SECONDS = [20, 19, 19, 18, 18, 17, 17, 16];

export function RaceDemo() {
  const { ref, frame, loop, playing } = useDemo(RACE_FRAMES);
  const letters = Math.min(frame, RACE_ANSWER.length);
  const solved = frame === RACE_FRAMES.length - 1;
  const seconds = RACE_SECONDS[frame];

  return (
    <div ref={ref} className="lp-demo" aria-hidden="true">
      <div className="lp-race__top">
        <span className="lp-badge">Target Word</span>
        <span className="lp-ring">
          <svg viewBox="0 0 44 44" width="44" height="44">
            <circle className="lp-ring__track" cx="22" cy="22" r="18" />
            <circle
              key={loop}
              className={`lp-ring__fill${playing ? '' : ' is-paused'}`}
              cx="22"
              cy="22"
              r="18"
              pathLength="100"
            />
          </svg>
          <span className="lp-ring__num">{seconds}</span>
        </span>
      </div>
      <div className="lp-race__puzzle">
        <span key={`${loop}-a`} className="tile tile--object tile--c0 lp-mini-tile lp-drop">
          <span className="tile__face">🐝</span>
        </span>
        <span key={`${loop}-b`} className="tile tile--object tile--c1 lp-mini-tile lp-drop" style={{ '--delay': '120ms' }}>
          <span className="tile__face">🍃</span>
        </span>
      </div>
      <div className={`lp-bar${solved ? ' is-solved' : ''}`}>
        {[...RACE_ANSWER].map((ch, i) => (
          <span key={i} className="lp-bar__slot">
            {i < letters && (
              <span key={loop} className="lp-pop">
                {ch}
              </span>
            )}
          </span>
        ))}
      </div>
      <span className={`lp-verdict${solved ? ' is-shown' : ''}`}>{solved ? 'Correct! ✓' : 'Check'}</span>
    </div>
  );
}

// Score: correct (+60), speed bonus (+24), then the streak flame holds.
const SCORE_FRAMES = [600, 900, 900, 2000];
const TOTALS = [180, 240, 264, 264];

export function ScoreDemo() {
  const { ref, frame, loop } = useDemo(SCORE_FRAMES);
  const total = useCountUp(TOTALS[Math.max(0, frame - 1)], TOTALS[frame], { duration: 600 });

  return (
    <div ref={ref} className="lp-demo lp-score" aria-hidden="true">
      <span className="lp-demo__label">Your score</span>
      <span key={TOTALS[frame]} className="lp-score__total lp-bump">
        <span className="lp-score__star">★</span> {total}
      </span>
      <div className="lp-score__gains">
        {frame >= 1 && (
          <span key={`${loop}-pts`} className="lp-gain lp-gain--points">
            +60 <small>solved</small>
          </span>
        )}
        {frame >= 2 && (
          <span key={`${loop}-speed`} className="lp-gain lp-gain--speed">
            +24 <small>speed bonus ⚡</small>
          </span>
        )}
      </div>
      {frame >= 3 && (
        <span key={`${loop}-streak`} className="lp-streak lp-drop">
          <span className="lp-streak__flame">🔥</span> 3 in a row
        </span>
      )}
    </div>
  );
}

// Win: the board as it was, rows slide to their new ranks, then the podium and confetti.
const WIN_FRAMES = [900, 1300, 2800];
const RIVALS = [
  { id: 'mia', name: 'Mia', before: 300, after: 384 },
  { id: 'sam', name: 'Sam', before: 240, after: 410 },
  { id: 'leo', name: 'Leo', before: 220, after: 290 },
  { id: 'ana', name: 'Ana', before: 180, after: 345 },
];
const byScore = (key) => [...RIVALS].sort((a, b) => b[key] - a[key]).map((p) => p.id);
const ORDER_BEFORE = byScore('before');
const ORDER_AFTER = byScore('after');
const ROW = 34;

export function WinDemo() {
  const { ref, frame, loop } = useDemo(WIN_FRAMES);
  const moved = frame >= 1;
  const order = moved ? ORDER_AFTER : ORDER_BEFORE;
  const podium = frame >= 2;
  const top3 = ORDER_AFTER.slice(0, 3).map((id) => RIVALS.find((p) => p.id === id));

  return (
    <div ref={ref} className="lp-demo lp-win" aria-hidden="true">
      <ol className="lp-board" style={{ height: RIVALS.length * ROW }}>
        {RIVALS.map((p) => (
          <BoardRow key={p.id} player={p} rank={order.indexOf(p.id)} moved={moved} />
        ))}
      </ol>
      <div className="lp-podium">
        {podium &&
          [top3[1], top3[0], top3[2]].map((p, i) => {
            const place = [2, 1, 3][i];
            return (
              <div key={`${loop}-${p.id}`} className={`lp-podium__spot lp-podium__spot--${place}`}>
                <Avatar id={p.id} name={p.name} />
                <span className="lp-podium__block">{place}</span>
              </div>
            );
          })}
      </div>
      {podium && <Confetti key={loop} contained />}
    </div>
  );
}

function BoardRow({ player, rank, moved }) {
  const score = useCountUp(player.before, moved ? player.after : player.before, { duration: 900 });
  return (
    <li className={`lp-board__row${rank === 0 && moved ? ' is-first' : ''}`} style={{ transform: `translateY(${rank * ROW}px)` }}>
      <span className="lp-board__rank">{rank + 1}</span>
      <Avatar id={player.id} name={player.name} />
      <span className="lp-board__name">{player.name}</span>
      <span className="lp-board__score">{score}</span>
    </li>
  );
}
