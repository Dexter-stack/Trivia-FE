import { useEffect, useState } from 'react';
import { claimDailyCoins, fetchCoins } from '../api/coins';
import { sound } from '../sound/sound';
import CoinCount from './CoinCount';

export const coinCardApi = { load: () => fetchCoins(), claim: () => claimDailyCoins() };

/**
 * Home's coin card (accounts only): the balance and today's login coins.
 * Hidden until the wallet loads, and when it can't. `onCoins` gets the
 * server's balance after a claim.
 */
export default function CoinCard({ api = coinCardApi, onCoins }) {
  const [wallet, setWallet] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    api
      .load()
      .then((w) => live && setWallet(w))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [api]);

  if (!wallet) return null;

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.claim();
      setWallet(next);
      onCoins?.(next.coins);
      if (next.earned > 0) sound.play('correct');
    } catch (err) {
      setError(err?.message || 'Could not collect your coins.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card coin-card" aria-label="Your coins">
      <p className="coin-card__balance">
        <CoinCount coins={wallet.coins} />
        <small>for lifelines and streak freezes</small>
      </p>
      {wallet.dailyLogin.claimedToday ? (
        <span className="coin-card__done">Collected today ✓</span>
      ) : (
        <button type="button" className="btn btn--yellow btn--small" onClick={claim} disabled={busy}>
          {busy ? 'Collecting…' : `Collect ${wallet.dailyLogin.amount} coins`}
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
