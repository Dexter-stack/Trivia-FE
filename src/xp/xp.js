// XP payloads (Trivia-BE XpService). XP is for accounts only and separate from
// match points; the server computes all of it, the client only displays it.
//
//   profile (login/register/Google user.xp, /state me.xp, /api/user xp):
//     { eligible, total_xp, level, xp_into_level, xp_for_next_level, message }
//   entry (RoundEnded.xp / MatchEnded.xp / /state xp, one per player):
//     { user_id, eligible, xp_earned, breakdown: { correct_answer, speed_bonus, streak_bonus, game_finished } | null,
//       new_total, level, xp_into_level, xp_for_next_level, level_up, message }
// Guests: eligible false, numbers null, message "Sign up to save your XP".
// xp_for_next_level is the size of the current level: progress = into / forNext.

const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

export const GUEST_XP_PROMPT = 'Sign up to save your XP';

export function toXpProfile(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    eligible: Boolean(p.eligible),
    total: num(p.total_xp),
    level: num(p.level),
    into: num(p.xp_into_level),
    forNext: num(p.xp_for_next_level),
    message: text(p.message),
  };
}

const BREAKDOWN = [
  ['correct_answer', 'correct'],
  ['speed_bonus', 'speed'],
  ['streak_bonus', 'streak'],
  ['game_finished', 'finished'],
];

export function toXpEntry(e) {
  const breakdown = e.breakdown && typeof e.breakdown === 'object' ? e.breakdown : null;
  return {
    userId: e.user_id,
    eligible: Boolean(e.eligible),
    earned: num(e.xp_earned) ?? 0,
    breakdown: breakdown && Object.fromEntries(BREAKDOWN.map(([from, to]) => [to, num(breakdown[from]) ?? 0])),
    total: num(e.new_total),
    level: num(e.level),
    into: num(e.xp_into_level),
    forNext: num(e.xp_for_next_level),
    levelUp: Boolean(e.level_up),
    message: text(e.message),
  };
}

/** The XP list of an event or /state; null when absent (older servers, or no XP yet). */
export function toXpList(list) {
  return Array.isArray(list) ? list.map(toXpEntry) : null;
}

/** An account's profile after a game, from its XP entry (for Home's level card). */
export const profileFromEntry = (e) =>
  e?.eligible ? { eligible: true, total: e.total, level: e.level, into: e.into, forNext: e.forNext, message: null } : null;

/** 0..1 through the current level, or null without numbers. */
export function levelProgress({ into, forNext } = {}) {
  if (into == null || !forNext) return null;
  return Math.max(0, Math.min(1, into / forNext));
}
