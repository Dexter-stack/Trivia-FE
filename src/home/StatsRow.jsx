import { fmt } from '../ui/look';
import { levelProgress } from '../xp/xp';

/**
 * Home's slim stats row (accounts): level and rank, coins, the daily
 * streak, and "Collect" while today's coins are waiting. A thin level bar
 * sits underneath, labelled with the stars left to the next level. Level
 * and coins open their sheets.
 */
export default function StatsRow({ xp, wallet, streak, collecting, onLevel, onCoins, onCollect }) {
  const showLevel = xp?.eligible && xp.level != null;
  const progress = showLevel ? (levelProgress({ into: xp.into, forNext: xp.forNext }) ?? 0) : null;
  const canCollect = wallet && !wallet.dailyLogin.claimedToday;
  const toNext = showLevel && xp.forNext != null && xp.into != null ? Math.max(0, xp.forNext - xp.into) : null;

  return (
    <section className="stats" aria-label="Your stats">
      <div className="stats__row">
        {showLevel && (
          <button type="button" className="stats__chip" onClick={onLevel} aria-label={`Level ${xp.level}${xp.rankTitle ? `, ${xp.rankTitle}` : ''}. Show level details`}>
            <span className="stats__lv">Lv {xp.level}</span>
            {xp.rankTitle && <span className="stats__rank">{xp.rankTitle}</span>}
          </button>
        )}
        {wallet && (
          <button type="button" className="stats__chip" onClick={onCoins} aria-label={`${wallet.coins} coins. What are coins for?`}>
            <span aria-hidden="true">🪙</span> {fmt(wallet.coins)}
          </button>
        )}
        {streak != null && (
          <span className="stats__chip stats__chip--plain" aria-label={`${streak}-day streak`}>
            <span aria-hidden="true">🔥</span> {streak}
          </span>
        )}
        {canCollect && (
          <button
            type="button"
            className="btn btn--yellow btn--small stats__collect"
            onClick={onCollect}
            disabled={collecting}
            aria-label={collecting ? undefined : `Collect ${wallet.dailyLogin.amount} coins`}
          >
            {collecting ? 'Collecting…' : (
              <>
                Collect<span className="stats__collect-amt"> +{wallet.dailyLogin.amount}</span>
              </>
            )}
          </button>
        )}
      </div>
      {showLevel && (
        <div
          className="stats__bar"
          role="progressbar"
          aria-label={`Progress to level ${xp.level + 1}`}
          aria-valuemin={0}
          aria-valuemax={xp.forNext ?? 0}
          aria-valuenow={xp.into ?? 0}
        >
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
      {toNext != null && (
        <p className="stats__left">
          {fmt(toNext)} ⭐ to level {xp.level + 1}
        </p>
      )}
    </section>
  );
}
