import { Link } from 'react-router';
import { prefersReducedMotion } from '../ui/motion';
import HeroRebus from './HeroRebus';
import { JoinDemo, RaceDemo, ScoreDemo, WinDemo } from './StepDemos';
import { RebusModeDemo, SentenceModeDemo } from './ModeDemos';
import { useInView } from './useDemo';
import { HeaderControls } from '../components/TopBar';
import './landing.css';

const STEPS = [
  {
    title: 'Join',
    text: 'Type the game PIN from the host’s screen, pick a name, and you’re in the lobby. No account needed.',
    Demo: JoinDemo,
  },
  {
    title: 'Race',
    text: 'Everyone gets the same picture puzzle at once. Tap the tiles into order before the ring runs out.',
    Demo: RaceDemo,
  },
  {
    title: 'Score',
    text: 'Each solved round scores 60 points. Answer faster for a speed bonus, and keep a streak going.',
    Demo: ScoreDemo,
  },
  {
    title: 'Win',
    text: 'The scoreboard reshuffles after every round. Finish on top to claim the podium.',
    Demo: WinDemo,
  },
];

const MODES = [
  {
    title: 'Rebus',
    text: 'Read the emoji and their little rules to find one word. 🌽 with C=H turns CORN into HORN.',
    Demo: RebusModeDemo,
  },
  {
    title: 'Sentence Builder',
    text: 'Put words, numbers and pictures in order to finish a saying or a fact, like “Every 🐶 has its day”.',
    Demo: SentenceModeDemo,
  },
];

const FEATURES = [
  { icon: '👥', title: 'Up to 20 friends', text: 'One PIN, one room, everyone racing the same clock.' },
  { icon: '🏆', title: 'Leaderboards', text: 'Sign up to keep your scores and see where you rank.' },
  { icon: '📅', title: 'Daily puzzle', text: 'A fresh rebus every day: three tries, keep your streak alive and share your grid.' },
  { icon: '⭐', title: 'Stars and ranks', text: 'Earn stars for right answers, speed and streaks, rise from JJC to Oga, and climb the weekly board.' },
];

/** The public front page for signed-out visitors. */
export default function LandingPage() {
  const motion = !prefersReducedMotion();
  return (
    <div className={`lp${motion ? ' lp--motion' : ''}`}>
      <a className="lp-skip" href="#lp-main">
        Skip to content
      </a>
      <header className="lp-nav">
        <span className="brand">[ REBUS PUZZLE GAME ]</span>
        <nav aria-label="Account" className="lp-nav__end">
          {/* The page itself explains how to play: just the sound controls here. */}
          <HeaderControls howToPlay={false} />
          <Link className="btn btn--small btn--panel" to="/login">
            Log in
          </Link>
        </nav>
      </header>

      <main id="lp-main" tabIndex={-1}>
        <section className="lp-hero" aria-labelledby="lp-title">
          <div className="lp-hero__text">
            <h1 id="lp-title" className="lp-hero__title">
              Guess the picture. <span className="accent">Beat your friends.</span>
            </h1>
            <p className="lp-hero__sub">Read the emoji clues, build the answer before the clock runs out, and race up to 20 friends.</p>
            <CallToAction label="Get started" />
          </div>
          <HeroRebus />
        </section>

        <Section id="lp-how" title="How it works" className="lp-how">
          <ol className="lp-steps">
            {STEPS.map(({ title, text, Demo }, i) => (
              <li key={title} className="lp-card lp-reveal" style={{ '--i': i }}>
                <div className="lp-card__head">
                  <span className="lp-step-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3>
                    <span className="sr-only">Step {i + 1}: </span>
                    {title}
                  </h3>
                </div>
                <p>{text}</p>
                <Demo />
              </li>
            ))}
          </ol>
        </Section>

        <Section id="lp-modes" title="Two ways to play">
          <ul className="lp-modes">
            {MODES.map(({ title, text, Demo }, i) => (
              <li key={title} className="lp-card lp-reveal" style={{ '--i': i }}>
                <h3>{title}</h3>
                <p>{text}</p>
                <Demo />
              </li>
            ))}
          </ul>
        </Section>

        <Section id="lp-features" title="Made for game night">
          <ul className="lp-features">
            {FEATURES.map((f, i) => (
              <li key={f.title} className={`lp-feature lp-reveal${f.soon ? ' is-soon' : ''}`} style={{ '--i': i }}>
                <span className="lp-feature__icon" aria-hidden="true">
                  {f.icon}
                </span>
                <h3>{f.title}</h3>
                {f.soon && <span className="lp-soon">Coming soon</span>}
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="lp-cta" title="Ready to play?" className="lp-final">
          <p className="lp-reveal" style={{ '--i': 1 }}>
            Got a PIN from a friend? Jump straight in. Want to host your own game? Sign up, it’s free.
          </p>
          <div className="lp-reveal" style={{ '--i': 2 }}>
            <CallToAction label="Play" />
          </div>
        </Section>
      </main>

      <footer className="lp-footer">
        <span className="brand">[ REBUS PUZZLE GAME ]</span>
        <nav aria-label="More">
          <Link to="/solo">Practise solo</Link>
          <Link to="/login">Log in</Link>
          <Link to="/signup">Sign up</Link>
        </nav>
        <small>© {new Date().getFullYear()} Rebus Puzzle Game</small>
      </footer>
    </div>
  );
}

function CallToAction({ label }) {
  return (
    <div className="lp-cta" role="group" aria-label={label}>
      <Link className="btn btn--green btn--big" to="/join">
        Play now as guest
      </Link>
      <Link className="btn btn--yellow btn--big" to="/signup">
        Sign up
      </Link>
    </div>
  );
}

/** A page section whose `.lp-reveal` children enter, staggered, the first time it scrolls into view. */
function Section({ id, title, className = '', children }) {
  const { ref, seen } = useInView({ threshold: 0.15 });
  return (
    <section ref={ref} className={`lp-section ${className}${seen ? ' is-in' : ''}`} aria-labelledby={id}>
      <h2 id={id} className="lp-section__title lp-reveal" style={{ '--i': 0 }}>
        {title}
      </h2>
      {children}
    </section>
  );
}
