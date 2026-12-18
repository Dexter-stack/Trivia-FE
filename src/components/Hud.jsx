import { fmt } from '../ui/look';

/** Top bar on round screens: round pill (and a back/leave button) | timer | score (none for the host, who doesn't play). */
export default function Hud({ left, center, score, right }) {
  return (
    <div className="hud">
      <div className="hud__left">{left}</div>
      <div>{center}</div>
      <div className="hud__right">
        {right}
        {right == null && score != null && (
          <p className="pill pill--score" aria-label={`Total score ${score}`}>
            <span aria-hidden="true">★</span> {fmt(score)}
          </p>
        )}
      </div>
    </div>
  );
}
