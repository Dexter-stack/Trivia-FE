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
