import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import Hud from '../components/Hud';
import RoundMeta from '../components/RoundMeta';
import AnswerBar from '../components/AnswerBar';
import RulesStrip from '../components/RulesStrip';
import TileBank from '../components/TileBank';
import Controls from '../components/Controls';
import HintPanel from '../components/HintPanel';
import GuideModal from '../components/GuideModal';
import ResultBanner from '../components/ResultBanner';
import GameOver from '../components/GameOver';
import AnswerReveal from '../multiplayer/AnswerReveal';
import NearMiss, { solutionTiles } from '../game/NearMiss';
import { useGame } from '../game/useGame';
import { shuffle } from '../game/shuffle';
import { POINTS_PER_ROUND } from '../game/scoring';
import { toTile } from '../multiplayer/adapters';
import { fetchPracticePack, fetchPracticePacks } from '../api/practice';
import { createPracticeHandlers } from '../practice/check';
import { removePack, savePack, savedPacks } from '../practice/store';
import { useOnline } from '../offline/useOnline';
import { useAnswerSounds, useMusic, useSoundCue } from '../sound/useSound';
import { withColors } from '../ui/look';

export const ROUNDS_PER_GAME = 10;

/** Server and device calls. Tests pass fakes. */
export const practiceApi = {
  list: () => fetchPracticePacks(),
  download: (category) => fetchPracticePack(category),
  saved: savedPacks,
  save: savePack,
  remove: removePack,
};

/** A practice game: up to ROUNDS_PER_GAME random puzzles from a saved pack. */
export function dealPractice(pack, rng = Math.random) {
  const puzzles = shuffle(pack.puzzles, rng).slice(0, ROUNDS_PER_GAME);
  return {
    category: pack.category,
    puzzles,
    rounds: puzzles.map((p, i) => ({
      id: String(i + 1),
      number: i + 1,
      mode: p.mode,
      category: p.category,
      prompt: p.prompt,
      slots: p.solution.length,
      tiles: p.tiles.map(toTile),
    })),
  };
}

/**
 * Offline practice: download packs while online, play them anywhere.
 * Answers are checked on the device (src/practice/check.js) and nothing is
 * sent or saved: no stars, coins, streaks or boards.
 */
export default function PracticeScreen({ api = practiceApi }) {
  const [game, setGame] = useState(null);
  const [round, setRound] = useState(0); // remounts the game on Play Again

  const play = useCallback((pack) => {
    setGame(dealPractice(pack));
    setRound((n) => n + 1);
  }, []);

  if (game) {
    const pack = api.saved().find((p) => p.category === game.category);
    return (
      <PracticePlay
        key={round}
        game={game}
        onRestart={() => (pack ? play(pack) : setGame(null))}
        onPickCategory={() => setGame(null)}
      />
    );
  }
  return <PackList api={api} onPlay={play} />;
}

function PackList({ api, onPlay }) {
  const online = useOnline();
  const [saved, setSaved] = useState(() => api.saved());
  const [offered, setOffered] = useState({ status: 'loading', packs: [], error: null });
  const [busy, setBusy] = useState(null); // category being downloaded
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setOffered((o) => ({ ...o, status: 'loading', error: null }));
    try {
      setOffered({ status: 'ready', packs: await api.list(), error: null });
    } catch (err) {
      setOffered({ status: 'error', packs: [], error: err?.message || 'Could not load the packs.' });
    }
  }, [api]);

  useEffect(() => {
    if (online) load();
  }, [online, load]);

  const download = async (category) => {
    setBusy(category);
    setError(null);
    try {
      api.save(await api.download(category));
      setSaved(api.saved());
    } catch (err) {
      setError(
        err?.name === 'QuotaExceededError'
          ? 'Your browser has no room to save this pack. Remove a pack and try again.'
          : `Could not download ${category}: ${err?.message || 'try again.'}`,
      );
    } finally {
      setBusy(null);
    }
  };

  const remove = (category) => {
    api.remove(category);
    setSaved(api.saved());
  };

  const versions = new Map(offered.packs.map((p) => [p.category, p.version]));
  const toDownload = offered.packs.filter((p) => !saved.some((s) => s.category === p.category));

  return (
    <main className="app practice">
      <p className="brand">[ REBUS PUZZLE GAME ]</p>
      <h1 className="title practice__title">
        <span aria-hidden="true">📥</span> Offline practice
      </h1>
      <p className="subtitle practice__note">
        Download a pack while you're online, then play it anywhere, even with no connection. Practice is just for fun: no stars, coins or
        streaks.
      </p>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="panel practice__section" aria-label="Your packs">
        <h2 className="label">Your packs</h2>
        {saved.length === 0 && <p className="practice__empty">No packs yet. Download one below.</p>}
        <ul className="practice__list">
          {saved.map((pack) => {
            const latest = versions.get(pack.category);
            const stale = online && latest != null && latest !== pack.version;
            return (
              <li key={pack.category} className="practice__pack card">
                <div className="practice__pack-text">
                  <strong>{pack.category}</strong>
                  <small>
                    {pack.puzzles.length} puzzles{stale ? ' · update ready' : ''}
                  </small>
                </div>
                <div className="practice__pack-actions">
                  <button type="button" className="btn btn--green btn--small" onClick={() => onPlay(pack)} aria-label={`Play ${pack.category}`}>
                    Play
                  </button>
                  {stale && (
                    <button
                      type="button"
                      className="btn btn--blue btn--small"
                      onClick={() => download(pack.category)}
                      disabled={busy != null}
                      aria-label={`Update ${pack.category}`}
                    >
                      {busy === pack.category ? 'Updating…' : 'Update'}
                    </button>
                  )}
                  <button type="button" className="link-btn link-btn--ink" onClick={() => remove(pack.category)} aria-label={`Remove ${pack.category}`}>
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="panel practice__section" aria-label="Download packs">
        <h2 className="label">Download</h2>
        {!online && <p className="practice__empty">Connect to the internet to download more packs.</p>}
        {online && offered.status === 'loading' && <p className="practice__empty">Looking for packs…</p>}
        {online && offered.status === 'error' && (
          <div role="alert">
            <p className="practice__empty">{offered.error}</p>
            <button type="button" className="btn btn--small" onClick={load}>
              Try again
            </button>
          </div>
        )}
        {online && offered.status === 'ready' && toDownload.length === 0 && (
          <p className="practice__empty">{offered.packs.length === 0 ? 'No practice packs yet. Check back soon.' : 'You have every pack.'}</p>
        )}
        {online && offered.status === 'ready' && toDownload.length > 0 && (
          <ul className="practice__list">
            {toDownload.map((pack) => (
              <li key={pack.category} className="practice__pack card">
                <div className="practice__pack-text">
                  <strong>{pack.category}</strong>
                  <small>{pack.puzzles} puzzles</small>
                </div>
                <button
                  type="button"
                  className="btn btn--yellow btn--small"
                  onClick={() => download(pack.category)}
                  disabled={busy != null}
                  aria-label={`Download ${pack.category}`}
                >
                  {busy === pack.category ? 'Downloading…' : 'Download'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grow" />
      <Link className="btn btn--block" to="/">
        Back to Home
      </Link>
    </main>
  );
}

function PracticePlay({ game, onRestart, onPickCategory }) {
  const handlers = useMemo(() => createPracticeHandlers(game.puzzles), [game.puzzles]);
  const extras = useMemo(() => ({ hint: handlers.hint, giveUp: handlers.giveUp }), [handlers]);
  const play = useGame(game.rounds, handlers.check, extras);
  const { state, round } = play;
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);

  const tiles = useMemo(() => withColors(round.tiles), [round.tiles]);
  const tileById = (id) => tiles.find((t) => t.id === id);
  const locked = ['checking', 'correct', 'givingUp', 'revealed'].includes(state.status);
  const roundOver = state.status === 'correct' || state.status === 'revealed';
  const finished = state.status === 'finished';
  useAnswerSounds(state.status);
  useMusic(finished ? null : 'round');
  useSoundCue('fanfare', finished, 300);

  if (finished) {
    return (
      <main className="app">
        <GameOver score={state.score} maxScore={game.rounds.length * POINTS_PER_ROUND} onRestart={onRestart} onPickCategory={onPickCategory}>
          <p className="subtitle practice__done">Practice is just for fun: nothing is saved, and it pays no stars.</p>
        </GameOver>
      </main>
    );
  }

  return (
    <main className="app app--game">
      <Hud
        score={state.score}
        left={
          <>
            <button type="button" className="icon-btn" aria-label="Back to packs" onClick={onPickCategory}>
              ←
            </button>
            <span className="pill">
              Round {state.roundIndex + 1} of {state.rounds.length}
            </span>
          </>
        }
        center={
          <span className="pill pill--teal practice__pill" aria-label="Practice: no stars">
            Practice<span className="practice__pill-more"> · no stars</span>
          </span>
        }
      />
      <RoundMeta round={round} />
      <AnswerBar
        tiles={state.answer.map(tileById)}
        mode={round.mode}
        slots={round.slots}
        onRemove={play.remove}
        disabled={locked}
        wrong={state.status === 'wrong'}
      />
      <ResultBanner
        status={state.status}
        solvedAnswer={state.solvedAnswer}
        points={state.lastPoints}
        error={state.error}
        onNext={play.next}
        isLastRound={play.isLastRound}
      />
      {state.status === 'revealed' && (
        <NearMiss key={round.id} tiles={solutionTiles(tiles, state.reveal?.tileIds)} mode={round.mode} title="The answer was" />
      )}
      {roundOver && <AnswerReveal answer={state.reveal} round={round} />}
      {!roundOver && (
        <>
          <RulesStrip round={round} />
          <TileBank tiles={state.bank.map(tileById)} placedIds={state.answer} onPlace={play.place} disabled={locked} />
          {state.showHint && <HintPanel hint={state.hint} onClose={play.toggleHint} />}
          <Controls
            onCheck={play.submit}
            onHint={play.toggleHint}
            onGiveUp={play.giveUp}
            onClear={play.clear}
            onGuide={() => setGuideOpen(true)}
            canCheck={!locked && state.answer.length > 0}
            checking={state.status === 'checking'}
            hintOpen={state.showHint}
            disabled={locked}
          />
        </>
      )}
      <GuideModal open={guideOpen} onClose={closeGuide} />
    </main>
  );
}
