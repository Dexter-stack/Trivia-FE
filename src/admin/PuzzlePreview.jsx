import { useMemo } from 'react';
import RoundMeta from '../components/RoundMeta';
import Tile from '../components/Tile';
import { toTile } from '../multiplayer/adapters';
import { withColors } from '../ui/look';

const noop = () => {};

/**
 * A puzzle as players see it at the start of a round: the badge, category,
 * clue, empty answer slots and the tile bank (in a fixed scrambled order,
 * never the answer's). Takes an admin puzzle ({mode, category, prompt,
 * tiles, slots | answer_tiles}).
 */
export default function PuzzlePreview({ puzzle }) {
  const tiles = useMemo(
    () => withColors([...(puzzle.tiles ?? [])].sort((a, b) => String(a.id).localeCompare(String(b.id))).map(toTile)),
    [puzzle.tiles],
  );
  const slots = puzzle.slots ?? puzzle.answer_tiles?.length ?? 0;
  const round = { mode: puzzle.mode === 'complete_sentence' ? 'sentence' : 'word', category: puzzle.category, prompt: puzzle.prompt };

  return (
    <section className="puzzle-preview" aria-label="Player view">
      <RoundMeta round={round} />
      <div className="puzzle-preview__slots" aria-label={`${slots} answer slots`}>
        {Array.from({ length: slots }, (_, i) => (
          <span key={i} className="slot" aria-hidden="true" />
        ))}
      </div>
      <div className="puzzle-preview__bank" aria-label="Tile bank">
        {tiles.map((t) => (
          <Tile key={t.id} tile={t} onClick={noop} disabled />
        ))}
      </div>
    </section>
  );
}
