/** Mode badge and category for the current round. */
export default function RoundMeta({ round }) {
  const sentence = round.mode === 'sentence';
  return (
    <section className="round-meta" aria-label="Round info">
      <span className={`mode-badge${sentence ? ' mode-badge--sentence' : ''}`}>
        {sentence ? 'Complete Sentence' : 'Target Word'}
      </span>
      <p className="category">
        Category: <span className="category__value">{round.category}</span>
      </p>
      {round.prompt && <p className="round-prompt">{round.prompt}</p>}
    </section>
  );
}
