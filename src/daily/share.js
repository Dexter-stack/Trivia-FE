// The daily result as text to share, and how to share it.

/** Where the share link points: VITE_SITE_URL, else this site. */
export function dailyUrl() {
  const base = (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  return `${base}/daily`;
}

/**
 * Rebus Daily #12 🧩 2/3
 * ⬜🟩⬜
 * 🟩🟩🟩
 * 🔥 5-day streak
 * https://site/daily
 * Plain lines only, so it pastes cleanly into WhatsApp.
 */
export function shareText(day, url = dailyUrl()) {
  const score = day.me.solved ? `${day.me.triesUsed}/${day.me.triesMax}` : `X/${day.me.triesMax}`;
  const lines = [`Rebus Daily #${day.number} 🧩 ${score}`, ...(day.result?.grid ?? [])];
  const streak = day.streak?.current ?? 0;
  if (streak > 0) lines.push(`🔥 ${streak}-day streak`);
  lines.push(url);
  return lines.join('\n');
}

export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/**
 * The phone's share sheet where there is one (Web Share API), else WhatsApp
 * in a new tab. Returns 'shared', 'whatsapp' or 'cancelled'.
 */
export async function shareResult(text, { nav = globalThis.navigator, open = (url) => globalThis.open?.(url, '_blank', 'noopener') } = {}) {
  if (typeof nav?.share === 'function') {
    try {
      await nav.share({ text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      // Share refused (e.g. not allowed here): fall back to WhatsApp.
    }
  }
  open(whatsappUrl(text));
  return 'whatsapp';
}
