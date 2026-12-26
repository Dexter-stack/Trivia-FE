import { winnersText } from './sponsoredFormat';

/** The prize (only shown when a game has one): description, winners and how they're contacted. */
export default function SponsoredPrize({ prize }) {
  if (!prize) return null;
  const winners = winnersText(prize.winners);
  return (
    <div className="sponsored-prize" aria-label="Prize">
      <p className="sponsored-prize__text">
        <span aria-hidden="true">🎁 </span>
        {prize.text}
      </p>
      {(winners || prize.contact) && (
        <p className="sponsored-prize__how">
          {winners}
          {winners && prize.contact ? ' · ' : ''}
          {prize.contact}
        </p>
      )}
    </div>
  );
}
