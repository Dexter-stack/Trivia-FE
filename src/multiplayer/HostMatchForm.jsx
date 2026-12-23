import { useState } from 'react';
import CategoryPicker from '../categories/CategoryPicker';
import { useCategories } from '../categories/useCategories';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from './difficulty';
import {
  DEFAULT_ROUNDS,
  DEFAULT_SECONDS,
  FRIENDLY_LABEL,
  ROOM_NAME_MAX,
  ROUND_CHOICES,
  SECONDS_CHOICES,
  isRankedChoice,
  poolSize,
} from './roomSettings';

/** Segmented radio buttons (same look as the difficulty picker). */
function Choice({ legend, name, options, value, onChange, format = String, isDisabled = () => false }) {
  return (
    <fieldset className="difficulty">
      <legend className="rounds-picker__label">{legend}</legend>
      <div className="difficulty__options">
        {options.map((o) => (
          <label key={o} className={`difficulty__option${value === o ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={name}
              value={o}
              checked={value === o}
              disabled={isDisabled(o)}
              onChange={() => onChange(o)}
              aria-label={format(o)}
            />
            <span className="difficulty__name">{format(o)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * "Host a match": category (or Mix + difficulty), rounds, seconds, an
 * optional room name and "I'll play too". Changing rounds or seconds from
 * the defaults makes a friendly game, labelled live. The server checks
 * every choice; onCreate gets the settings for createRoom().
 */
export default function HostMatchForm({ isAdmin, busy, error, onCreate }) {
  const { data, status } = useCategories();
  const [category, setCategory] = useState(null);
  const [difficulty, setDifficulty] = useState(DEFAULT_DIFFICULTY);
  const [rounds, setRounds] = useState(DEFAULT_ROUNDS);
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS);
  const [name, setName] = useState('');
  const [play, setPlay] = useState(!isAdmin);

  const pool = poolSize(data, category, difficulty);
  const tooMany = (n) => n > pool;
  // Keep the chosen rounds within the pool when the category or difficulty changes.
  const fit = (nextPool) => setRounds((r) => (r <= nextPool ? r : ([...ROUND_CHOICES].reverse().find((n) => n <= nextPool) ?? r)));
  const pickCategory = (value) => {
    setCategory(value);
    fit(poolSize(data, value, difficulty));
  };
  const pickDifficulty = (value) => {
    setDifficulty(value);
    fit(poolSize(data, category, value));
  };
  const ranked = isRankedChoice(rounds, seconds);

  const submit = () =>
    onCreate({
      category,
      difficulty: category ? undefined : difficulty,
      rounds,
      seconds,
      name: name.trim() || undefined,
      play,
    });

  return (
    <>
      <label className="play-toggle">
        <input type="checkbox" checked={play} onChange={(e) => setPlay(e.target.checked)} />
        <span>
          <b>I&apos;ll play too</b>
          <small>{play ? 'You race the others and take a player spot.' : 'You run the game on a big screen without playing.'}</small>
        </span>
      </label>

      <CategoryPicker value={category} onChange={pickCategory} data={data} status={status} name="room-category" />

      {category == null && (
        <fieldset className="difficulty">
          <legend className="rounds-picker__label">Difficulty</legend>
          <div className="difficulty__options">
            {DIFFICULTIES.map((d) => (
              <label key={d.value} className={`difficulty__option${difficulty === d.value ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="difficulty"
                  value={d.value}
                  checked={difficulty === d.value}
                  onChange={() => pickDifficulty(d.value)}
                />
                <span className="difficulty__name">{d.label}</span>
              </label>
            ))}
          </div>
          <p className="difficulty__hint">{DIFFICULTIES.find((d) => d.value === difficulty).hint}</p>
        </fieldset>
      )}

      <Choice
        legend="Rounds"
        name="rounds"
        options={ROUND_CHOICES}
        value={rounds}
        onChange={setRounds}
        format={(n) => `${n} rounds`}
        isDisabled={tooMany}
      />
      <Choice
        legend="Seconds per round"
        name="seconds"
        options={SECONDS_CHOICES}
        value={seconds}
        onChange={setSeconds}
        format={(n) => `${n} sec`}
      />

      <label className="field room-name">
        <span className="rounds-picker__label">Room name (optional)</span>
        <input
          value={name}
          maxLength={ROOM_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          placeholder="Friday quiz night"
          autoComplete="off"
        />
      </label>

      <p className={`ranked-note${ranked ? '' : ' ranked-note--friendly'}`} role="status">
        {ranked ? 'Ranked game: counts for the boards' : FRIENDLY_LABEL}
      </p>

      {error && (
        <p className="form-error form-error--dark" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn--green btn--big btn--block" onClick={submit} disabled={busy}>
        {busy ? 'Creating…' : 'Create room'}
      </button>
    </>
  );
}
