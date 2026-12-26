/** The prize fields, as the server takes them. */
export const NO_PRIZE = { has_prize: false, prize: '', prize_winners: 1, prize_contact: '' };

export const prizeFrom = (g) => ({
  has_prize: g?.has_prize === true,
  prize: g?.prize ?? '',
  prize_winners: g?.prize_winners ?? 1,
  prize_contact: g?.prize_contact ?? '',
});

/** What to send: the switch and, only when it's on, the details. */
export const prizeBody = (p) =>
  p.has_prize
    ? { has_prize: true, prize: p.prize.trim(), prize_winners: Number(p.prize_winners) || null, prize_contact: p.prize_contact.trim() }
    : { has_prize: false };

const first = (e) => (Array.isArray(e) ? e[0] : e);

/**
 * "This game has a prize" (off by default). On: the description, how many
 * winners and how they'll be contacted, all required. Off: the fields are
 * hidden and players see nothing about prizes. Locked once the game starts.
 */
export default function PrizeFields({ value, onChange, errors = {}, locked = false }) {
  const set = (field) => (e) => onChange({ ...value, [field]: e.target.value });
  const lockedError = first(errors.has_prize);

  return (
    <fieldset className="admin-prize" disabled={locked}>
      <legend className="sr-only">Prize</legend>
      <label className="admin-switch">
        <input type="checkbox" role="switch" checked={value.has_prize} onChange={(e) => onChange({ ...value, has_prize: e.target.checked })} />
        <span>This game has a prize</span>
      </label>
      {locked && <small className="admin-muted">The prize can&apos;t be added, changed or removed once the game has started.</small>}
      {lockedError && <small className="form-error">{lockedError}</small>}
      {value.has_prize && (
        <div className="admin-prize__fields">
          <label className="field">
            <span>Prize description</span>
            <input value={value.prize} onChange={set('prize')} maxLength={300} placeholder="e.g. ₦5,000 airtime each" required />
            {errors.prize && <small className="form-error">{first(errors.prize)}</small>}
          </label>
          <label className="field">
            <span>How many winners</span>
            <input type="number" min={1} max={100} value={value.prize_winners} onChange={set('prize_winners')} required />
            {errors.prize_winners && <small className="form-error">{first(errors.prize_winners)}</small>}
          </label>
          <label className="field">
            <span>How winners will be contacted</span>
            <input value={value.prize_contact} onChange={set('prize_contact')} maxLength={200} placeholder="e.g. By email within 3 days" required />
            {errors.prize_contact && <small className="form-error">{first(errors.prize_contact)}</small>}
          </label>
        </div>
      )}
    </fieldset>
  );
}
