import { useState } from 'react';
import { shareResult } from '../daily/share';
import { trackShare } from '../api/reports';

/**
 * Text to share, with Share (the phone's share sheet, else WhatsApp) and
 * Copy. Used by the daily result and challenge links.
 */
export default function SharePanel({ text, label = 'Share', shareLabel = 'Share', kind = null, code = null }) {
  const [note, setNote] = useState(null);

  const share = async () => {
    if (kind) trackShare(kind, code);
    const how = await shareResult(text);
    if (how === 'whatsapp') setNote('Opening WhatsApp…');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind) trackShare(kind, code);
      setNote('Copied! Paste it anywhere.');
    } catch {
      setNote('Could not copy: select the text above instead.');
    }
  };

  return (
    <section className="daily-share card" aria-label={label}>
      <pre className="daily-share__text">{text}</pre>
      <div className="btn-row">
        <button type="button" className="btn btn--green" onClick={share}>
          {shareLabel}
        </button>
        <button type="button" className="btn btn--panel" onClick={copy}>
          Copy
        </button>
      </div>
      {note && (
        <p className="daily-share__note" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
