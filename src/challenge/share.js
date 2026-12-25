// Challenge links as text to share. Plain lines, so they paste cleanly into WhatsApp.
import { scoreLine } from './score';

/** The link to share: the server's url, else this site's /c/{code}. */
export function challengeUrl(challenge) {
  if (challenge.url) return challenge.url;
  const base = (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  return `${base}/c/${challenge.code}`;
}

/**
 * The sender's message (the time only on a timed challenge):
 *   Rebus challenge 🧩 I got 12/15 in 2m 40s. Beat me!
 *   https://site/c/K7P2QX
 */
export function challengeText(challenge) {
  const { solved, timeMs } = challenge.sender;
  return [`Rebus challenge 🧩 I got ${scoreLine(solved, challenge.roundsTotal, timeMs)}. Beat me!`, challengeUrl(challenge)].join('\n');
}

/**
 * A player passing it on:
 *   Rebus challenge 🧩 I got 6/10 in 3m 5s on Ada's challenge. Your turn!
 *   https://site/c/K7P2QX
 */
export function passOnText(challenge, solved, timeMs = null) {
  return [
    `Rebus challenge 🧩 I got ${scoreLine(solved, challenge.roundsTotal, challenge.timed ? timeMs : null)} on ${challenge.sender.name}'s challenge. Your turn!`,
    challengeUrl(challenge),
  ].join('\n');
}
