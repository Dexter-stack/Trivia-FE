import { fmt } from '../ui/look';

/** "🪙 120" with a screen-reader word. */
export default function CoinCount({ coins, className = '' }) {
  return (
    <span className={`coin-count ${className}`.trim()}>
      <span aria-hidden="true">🪙 </span>
      {fmt(coins)}
      <span className="sr-only"> coins</span>
    </span>
  );
}
