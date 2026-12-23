// All-time leaderboard (Trivia-BE LeaderboardController).
//   GET /api/leaderboard?limit=N (1-100) -> { data: [Entry], me: Entry|null }
//   Entry = { rank, user_id, name, total_points, matches_played, wins, best_score }
// Totals come from finished matches only; tied players share a rank.
import { apiRequest } from './client';

export const LEADERBOARD_LIMIT = 50;

const toEntry = (e) => ({
  rank: e.rank,
  id: e.user_id,
  name: e.name,
  totalPoints: e.total_points ?? 0,
  matchesPlayed: e.matches_played ?? 0,
  wins: e.wins ?? 0,
  bestScore: e.best_score ?? 0,
});

export async function fetchLeaderboard(limit = LEADERBOARD_LIMIT) {
  const body = await apiRequest(`/api/leaderboard?limit=${limit}`);
  return {
    entries: (body?.data ?? []).map(toEntry),
    me: body?.me ? toEntry(body.me) : null,
  };
}

// XP leaderboards (Trivia-BE XpLeaderboardController), accounts only: guests get
// 403 code "account_required". Cached for 60 s on the server.
//   GET /api/leaderboards/weekly | /api/leaderboards/all-time ->
//   { data: { period: weekly|all_time, timezone, starts_at, resets_at (null for all-time),
//             entries: [{ rank, user_id, name, xp, level, rank_title }] (top 50, ties share a rank),
//             me: { rank | null, user_id, name, xp, level, rank_title } } }
// me.rank is null until the caller has XP in that period. level is the overall level.
export const XP_PERIODS = ['weekly', 'all-time'];

const toXpRow = (e) => ({
  rank: e.rank ?? null,
  id: e.user_id,
  name: e.name,
  xp: Number(e.xp) || 0,
  level: e.level ?? null,
  rankTitle: typeof e.rank_title === 'string' && e.rank_title ? e.rank_title : null,
});

export async function fetchXpLeaderboard(period) {
  if (!XP_PERIODS.includes(period)) throw new Error(`Unknown XP leaderboard: ${period}`);
  const body = await apiRequest(`/api/leaderboards/${period}`);
  const d = body?.data ?? {};
  return {
    period: d.period ?? period,
    timezone: d.timezone ?? null,
    resetsAt: d.resets_at ? Date.parse(d.resets_at) : null,
    entries: (d.entries ?? []).map(toXpRow),
    me: d.me ? toXpRow(d.me) : null,
  };
}
