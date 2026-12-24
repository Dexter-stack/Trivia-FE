// XP payloads (Trivia-BE XpService). XP is for accounts only and separate from
// match points; the server computes all of it, the client only displays it.
// Players see XP as "stars" (decision 1); the code and the API keep the name XP.
//
//   profile (login/register/Google user.xp, /state me.xp, /api/user xp):
//     { eligible, total_xp, level, xp_into_level, xp_for_next_level, rank_title, next_rank, message }
//   entry (RoundEnded.xp / MatchEnded.xp / /state xp, one per player):
//     { user_id, eligible, xp_earned,
//       breakdown: { correct_answer, speed_bonus, streak_bonus, game_finished, fever_bonus, boss_bonus } | null,
//       new_total, level, xp_into_level, xp_for_next_level, level_up,
//       rank_title, next_rank: { title, level, xp } | null, rank_up, fever: { fast_streak, multiplier },
//       coins_earned (rooms), message }
// Guests: eligible false, numbers null, message "Sign up to save your stars".
// xp_for_next_level is the size of the current level: progress = into / forNext.

const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

export const GUEST_XP_PROMPT = 'Sign up to save your stars';

function toNextRank(r) {
  if (!r || typeof r !== 'object' || !text(r.title)) return null;
  return { title: text(r.title), level: num(r.level), xp: num(r.xp) };
}

/** Fast solves in a row (fever) and the multiplier they earn on the streak part. */
export function toFever(f) {
  if (!f || typeof f !== 'object') return null;
  return { fastStreak: num(f.fast_streak) ?? 0, multiplier: num(f.multiplier) ?? 1 };
}

export function toXpProfile(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    eligible: Boolean(p.eligible),
    total: num(p.total_xp),
    level: num(p.level),
    into: num(p.xp_into_level),
    forNext: num(p.xp_for_next_level),
    rankTitle: text(p.rank_title),
    nextRank: toNextRank(p.next_rank),
    message: text(p.message),
  };
}

const BREAKDOWN = [
  ['correct_answer', 'correct'],
  ['speed_bonus', 'speed'],
  ['streak_bonus', 'streak'],
  ['game_finished', 'finished'],
  ['fever_bonus', 'fever'],
  ['boss_bonus', 'boss'],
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
    rankTitle: text(e.rank_title),
    nextRank: toNextRank(e.next_rank),
    rankUp: Boolean(e.rank_up),
    fever: toFever(e.fever),
    // Boss-round coins (ranked rooms); separate from stars.
    coins: num(e.coins_earned) ?? 0,
    message: text(e.message),
  };
}

/** The XP list of an event or /state; null when absent (older servers, or no XP yet). */
export function toXpList(list) {
  return Array.isArray(list) ? list.map(toXpEntry) : null;
}

/** An account's profile after a game, from its XP entry (for Home's level card). */
export const profileFromEntry = (e) =>
  e?.eligible
    ? {
        eligible: true,
        total: e.total,
        level: e.level,
        into: e.into,
        forNext: e.forNext,
        rankTitle: e.rankTitle ?? null,
        nextRank: e.nextRank ?? null,
        message: null,
      }
    : null;

/** 0..1 through the current level, or null without numbers. */
export function levelProgress({ into, forNext } = {}) {
  if (into == null || !forNext) return null;
  return Math.max(0, Math.min(1, into / forNext));
}
