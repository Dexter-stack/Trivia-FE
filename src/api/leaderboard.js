// Points leaderboard (Trivia-BE LeaderboardController).
//   GET /api/leaderboard?limit=N (1-100) -> { data: [Entry], me: Entry|null }
//   Entry = { rank, user_id, name, total_points, matches_played, wins, best_score }
//   me also has next: { user_id, name, total_points, gap } | null (the player just above)
// Ranked, finished matches only; tied players share a rank.
import { apiRequest } from './client';

export const LEADERBOARD_LIMIT = 50;

const toNext = (n, field) => (n ? { id: n.user_id, name: n.name, score: Number(n[field]) || 0, gap: Number(n.gap) || 0 } : null);

const toEntry = (e) => ({
  rank: e.rank,
  id: e.user_id,
  name: e.name,
  totalPoints: e.total_points ?? 0,
  matchesPlayed: e.matches_played ?? 0,
  wins: e.wins ?? 0,
  bestScore: e.best_score ?? 0,
  next: toNext(e.next, 'total_points'),
});

export async function fetchLeaderboard(limit = LEADERBOARD_LIMIT) {
  const body = await apiRequest(`/api/leaderboard?limit=${limit}`);
  return {
    entries: (body?.data ?? []).map(toEntry),
    me: body?.me ? toEntry(body.me) : null,
  };
}

// Stars boards (Trivia-BE XpLeaderboardController), accounts only: guests get
// 403 code "account_required". Cached for 60 s on the server. Friendly rooms,
// challenges and guests never count.
//   GET /api/leaderboards/today | weekly | all-time  [?state=lagos | ?scope=friends] ->
//   { data: { period: today|weekly|all_time, scope: everyone|state|friends, state, timezone,
//             starts_at, resets_at (null for all-time),
//             entries: [{ rank, user_id, name, xp, level, rank_title }] (top 50, ties share a rank),
//             me: { rank | null, user_id, name, xp, level, rank_title, in_scope, next: { user_id, name, xp, gap } | null } } }
// me.rank is null until the caller has stars on that board (or is from another state).
export const XP_PERIODS = ['today', 'weekly', 'all-time'];

const toXpRow = (e) => ({
  rank: e.rank ?? null,
  id: e.user_id,
  name: e.name,
  xp: Number(e.xp) || 0,
  level: e.level ?? null,
  rankTitle: typeof e.rank_title === 'string' && e.rank_title ? e.rank_title : null,
  inScope: e.in_scope !== false,
  next: toNext(e.next, 'xp'),
});

/** filter: { state } for one state's board, or { friends: true } for you and your friends. */
export async function fetchXpLeaderboard(period, { state = null, friends = false } = {}) {
  if (!XP_PERIODS.includes(period)) throw new Error(`Unknown XP leaderboard: ${period}`);
  const query = friends ? '?scope=friends' : state ? `?state=${encodeURIComponent(state)}` : '';
  const body = await apiRequest(`/api/leaderboards/${period}${query}`);
  const d = body?.data ?? {};
  return {
    period: d.period ?? period,
    scope: d.scope ?? 'everyone',
    state: d.state ?? null,
    timezone: d.timezone ?? null,
    resetsAt: d.resets_at ? Date.parse(d.resets_at) : null,
    entries: (d.entries ?? []).map(toXpRow),
    me: d.me ? toXpRow(d.me) : null,
  };
}

/** Set (or clear, with null) the account's home state. Returns the updated user. */
export async function saveMyState(state) {
  return apiRequest('/api/user', { method: 'PATCH', body: { state } });
}
