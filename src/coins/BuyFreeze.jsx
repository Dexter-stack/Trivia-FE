import { useState } from 'react';
import { coinError } from '../api/coins';
import CoinCount from './CoinCount';

/**
 * "Buy a freeze · 🪙100" under the daily streak, while the player holds
 * fewer than the most allowed. The server checks the balance and the price.
 */
export default function BuyFreeze({ streak, coins, buy, onBought }) {
  const [price, setPrice] = useState(streak.freezePrice);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  if (!buy || price == null || streak.freezes >= streak.freezesMax) {
    return message ? (
      <p className="buy-freeze__msg" role="status">
        {message}
      </p>
    ) : null;
  }

  const press = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const bought = await buy(price);
      onBought(bought);
      setMessage('🧊 Freeze bought. It covers one missed day.');
    } catch (err) {
      const refusal = coinError(err);
      if (refusal.price != null) setPrice(refusal.price);
      setMessage(refusal.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="buy-freeze">
      {coins != null && <CoinCount coins={coins} />}
      <button
        type="button"
        className="btn btn--small btn--blue"
        onClick={press}
        disabled={busy || (coins != null && coins < price)}
        aria-label={busy ? 'Buying a freeze' : `Buy a freeze for ${price} coins`}
      >
        {busy ? 'Buying…' : 'Buy a freeze'} · 🪙{price}
      </button>
      {message && (
        <p className="buy-freeze__msg" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
