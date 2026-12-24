import { useState } from 'react';
import { Link } from 'react-router';
import { coinError } from '../api/coins';
import CoinCount from './CoinCount';

const LIFELINES = [
  { key: 'first_tile', price: 'firstTile', label: 'First tile', help: 'Puts the first answer tile in place' },
  { key: 'eliminate', price: 'eliminate', label: 'Remove a decoy', help: 'Greys out one tile that is not in the answer' },
];

/**
 * Solo lifelines, bought with coins on the server (accounts only). The
 * server decides the tile and the price; this only shows the result.
 * Lifelines never change the stars a solve pays. Render it with the
 * round as its key, so per-round state starts fresh.
 */
export default function Lifelines({ wallet, round, pinned, eliminated, disabled, buy, onFirstTile, onEliminated, from = '/solo' }) {
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);
  // The server can know of fewer decoys (a copy of an answer tile is not one).
  const [outOfDecoys, setOutOfDecoys] = useState(false);

  if (wallet.status === 'off' || wallet.status === 'loading' || wallet.status === 'error') return null;
  if (wallet.status === 'signup') {
    return (
      <p className="lifelines__signup">
        <span aria-hidden="true">🪙 </span>
        <Link to="/signup" state={{ from }}>
          Sign up
        </Link>{' '}
        to collect coins for lifelines.
      </p>
    );
  }

  const { coins, prices } = wallet.wallet;
  const decoysLeft = !outOfDecoys && round.tiles.length - round.slots - eliminated.length > 0;
  const cheapest = Math.min(...LIFELINES.map((l) => prices[l.price] ?? Infinity));

  const unavailable = (l) => {
    if (prices[l.price] == null) return 'off';
    if (l.key === 'first_tile' && pinned) return 'used';
    if (l.key === 'eliminate' && !decoysLeft) return 'none';
    return null;
  };

  const press = async (l) => {
    setBusy(l.key);
    setMessage(null);
    try {
      const result = await buy(l.key, prices[l.price]);
      wallet.setCoins(result.coins);
      if (l.key === 'first_tile') onFirstTile(result.tileId);
      else onEliminated(result.eliminated);
    } catch (err) {
      const refusal = coinError(err);
      if (refusal.price != null) wallet.setPrice(l.price, refusal.price);
      if (err?.data?.coins != null) wallet.setCoins(Number(err.data.coins));
      if (refusal.noDecoys) setOutOfDecoys(true);
      setMessage(refusal.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="lifelines" aria-label="Lifelines">
      <CoinCount coins={coins} className="lifelines__coins" />
      {LIFELINES.filter((l) => unavailable(l) !== 'off').map((l) => {
        const why = unavailable(l);
        const price = prices[l.price];
        return (
          <button
            key={l.key}
            type="button"
            className="btn btn--small btn--panel lifelines__btn"
            title={l.help}
            disabled={disabled || busy !== null || why !== null || coins < price}
            onClick={() => press(l)}
            aria-label={why === 'none' ? 'No decoys left' : why === 'used' ? `${l.label} used` : `${l.label} for ${price} coins`}
          >
            {busy === l.key ? 'Buying…' : why === 'none' ? 'No decoys left' : why === 'used' ? `${l.label} ✓` : l.label}
            {why === null && <span className="lifelines__price"> · 🪙{price}</span>}
          </button>
        );
      })}
      {message ? (
        <p className="lifelines__msg" role="status">
          {message}
        </p>
      ) : (
        coins < cheapest && <p className="lifelines__msg">Collect coins on Home every day.</p>
      )}
    </section>
  );
}
