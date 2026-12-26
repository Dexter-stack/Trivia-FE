import { useMemo } from 'react';
import Tile from '../components/Tile';
import { withColors } from '../ui/look';
import ReportPuzzle from '../report/ReportPuzzle';

const noop = () => {};

/**
 * "The answer was…" after a round, for everyone: the answer in words, the
 * puzzle's tiles in solution order, why they read that way, and an optional
 * fun fact. The server sends the answer only once the round is over.
 * `report`: the round's context for "Report puzzle" (none in practice).
 */
export default function AnswerReveal({ answer, round, report = null }) {
  const tiles = useMemo(() => {
    if (!answer || !round) return [];
    const byId = new Map(withColors(round.tiles).map((t) => [t.id, t]));
    return answer.tileIds.map((id) => byId.get(id)).filter(Boolean);
  }, [answer, round]);

  if (!answer || !round || answer.round !== round.number) return null;
  if (!answer.text && tiles.length === 0) return null;

  return (
    <section className="answer-reveal" aria-label="The answer">
      <p className="label">The answer was</p>
      {answer.text && <p className="answer-reveal__text">{answer.text}</p>}
      {tiles.length > 0 && (
        <div className="answer-reveal__tiles" aria-label="Answer tiles in order">
          {tiles.map((tile) => (
            <Tile key={tile.id} tile={tile} onClick={noop} disabled />
          ))}
        </div>
      )}
      {answer.explanation && <p className="answer-reveal__why">{answer.explanation}</p>}
      {answer.funFact && (
        <p className="answer-reveal__fact">
          <b>Fun fact:</b> {answer.funFact}
        </p>
      )}
      {report && <ReportPuzzle context={report} />}
    </section>
  );
}
