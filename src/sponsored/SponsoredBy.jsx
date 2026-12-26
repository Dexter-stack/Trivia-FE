/**
 * "Sponsored by [logo] Brand". `size`: "card" on the lobby, results and
 * Home; "strip" during rounds, one slim line that sits in the page flow
 * (never over the puzzle). The brand's colour is only an accent (a thin
 * border), never behind text, so any colour stays readable.
 */
export default function SponsoredBy({ brand, size = 'card', className = '' }) {
  if (!brand?.name) return null;
  const px = size === 'strip' ? 18 : 28;
  return (
    <p className={`sponsored-by sponsored-by--${size} ${className}`.trim()} style={brand.colour ? { '--brand': brand.colour } : undefined}>
      <span className="sponsored-by__label">Sponsored by</span>
      {brand.logoUrl && <img className="sponsored-by__logo" src={brand.logoUrl} alt="" height={px} loading="lazy" decoding="async" />}
      <b className="sponsored-by__name">{brand.name}</b>
    </p>
  );
}
