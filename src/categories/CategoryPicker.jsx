import { fmt } from '../ui/look';

const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

/**
 * A card per category plus Mix (value null). Categories under the server's
 * minimum show "Coming soon" and can't be picked. Without data (loading,
 * or the request failed) only Mix is offered.
 */
export default function CategoryPicker({ value, onChange, data, status, name = 'category', legend = 'Category' }) {
  const categories = data?.categories ?? [];
  const min = data?.minPuzzles ?? 15;

  return (
    <fieldset className="cat-picker">
      <legend className="label">{legend}</legend>
      <div className="cat-picker__grid">
        <CategoryCard
          name={name}
          title="Mix"
          detail={data ? `Every category · ${plural(data.mix.puzzles, 'puzzle')}` : 'Every category'}
          checked={value == null}
          onSelect={() => onChange(null)}
        />
        {categories.map((c) => (
          <CategoryCard
            key={c.name}
            name={name}
            title={c.name}
            detail={c.playable ? plural(c.puzzles, 'puzzle') : `${fmt(c.puzzles)} of ${fmt(min)} puzzles`}
            soon={!c.playable}
            checked={value === c.name}
            onSelect={() => onChange(c.name)}
          />
        ))}
      </div>
      {status === 'loading' && (
        <p className="cat-picker__note" role="status">
          Loading categories…
        </p>
      )}
      {status === 'error' && <p className="cat-picker__note">Could not load the categories, so Mix it is.</p>}
    </fieldset>
  );
}

function CategoryCard({ name, title, detail, soon = false, checked, onSelect }) {
  return (
    <label className={`cat-card${checked ? ' cat-card--on' : ''}${soon ? ' cat-card--soon' : ''}`}>
      <input type="radio" name={name} className="sr-only" checked={checked} disabled={soon} onChange={onSelect} />
      <span className="cat-card__title">{title}</span>
      <span className="cat-card__detail">{detail}</span>
      {soon && <span className="cat-card__soon">Coming soon</span>}
    </label>
  );
}
