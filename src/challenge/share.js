// Challenge links as text to share. Plain lines, so they paste cleanly into WhatsApp.

/** The link to share: the server's url, else this site's /c/{code}. */
export function challengeUrl(challenge) {
  if (challenge.url) return challenge.url;
  const base = (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  return `${base}/c/${challenge.code}`;
}

/**
 * The sender's message:
 *   Rebus challenge 🧩 I got 8/10. Beat me!
 *   https://site/c/K7P2QX
 */
export function challengeText(challenge) {
  const { solved } = challenge.sender;
  return [`Rebus challenge 🧩 I got ${solved}/${challenge.roundsTotal}. Beat me!`, challengeUrl(challenge)].join('\n');
}

/**
 * A player passing it on:
 *   Rebus challenge 🧩 I got 6/10 on Ada's challenge. Your turn!
 *   https://site/c/K7P2QX
 */
export function passOnText(challenge, solved) {
  return [
    `Rebus challenge 🧩 I got ${solved}/${challenge.roundsTotal} on ${challenge.sender.name}'s challenge. Your turn!`,
    challengeUrl(challenge),
  ].join('\n');
}
