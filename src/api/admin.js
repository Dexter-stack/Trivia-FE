// The admin area (Trivia-BE Admin\*Controller). Admins only: the server
// answers everyone else 401/403 on every route.
//
//   GET   /api/admin/overview?range=today|7d|30d        -> { data: overview + attention }
//   GET   /api/admin/log?subject_type&subject_id&page   -> { data: [entry], meta }
//   GET   /api/admin/players?search&filter&page         -> { data: [player], meta }
//   GET   /api/admin/players/{id}                       -> { data: player detail }
//   PATCH /api/admin/players/{id} {name?, is_test?}      -> { data: player detail }
//   POST  /api/admin/players/{id}/suspend {reason}      -> { data: player detail }
//   POST  /api/admin/players/{id}/unsuspend             -> { data: player detail }
//   GET   /api/admin/reports                            -> { data: [by puzzle] }
//   POST  /api/admin/reports/puzzles/{id} {action: fixed|dismissed|switch_off}
//   GET   /api/admin/daily                              -> { data: [day] }
//   PUT   /api/admin/daily/{date} {puzzle_id}           -> { data: [day] }
//   POST  /api/admin/daily/{date}/move {direction: up|down} -> { data: [day] }
//   POST  /api/admin/puzzles/{id}/approve | /reject     -> { data: puzzle }
import { apiRequest } from './client';

const data = (body) => body?.data ?? body;
const page = (body) => ({
  items: body?.data ?? [],
  page: body?.meta?.current_page ?? 1,
  lastPage: body?.meta?.last_page ?? 1,
  total: body?.meta?.total ?? (body?.data ?? []).length,
});
const id = (v) => encodeURIComponent(v);

export const fetchOverview = async (range = '7d') => data(await apiRequest(`/api/admin/overview?range=${id(range)}`));

export async function fetchLog({ subjectType, subjectId, page: p = 1 } = {}) {
  const q = new URLSearchParams({ page: String(p) });
  if (subjectType) q.set('subject_type', subjectType);
  if (subjectId) q.set('subject_id', String(subjectId));
  return page(await apiRequest(`/api/admin/log?${q}`));
}

export async function fetchPlayers({ search = '', filter = 'all', page: p = 1 } = {}) {
  const q = new URLSearchParams({ page: String(p), filter });
  if (search.trim()) q.set('search', search.trim());
  return page(await apiRequest(`/api/admin/players?${q}`));
}
export const fetchPlayer = async (userId) => data(await apiRequest(`/api/admin/players/${id(userId)}`));
export const updatePlayer = async (userId, changes) =>
  data(await apiRequest(`/api/admin/players/${id(userId)}`, { method: 'PATCH', body: changes }));
export const suspendPlayer = async (userId, reason) =>
  data(await apiRequest(`/api/admin/players/${id(userId)}/suspend`, { method: 'POST', body: { reason } }));
export const unsuspendPlayer = async (userId) =>
  data(await apiRequest(`/api/admin/players/${id(userId)}/unsuspend`, { method: 'POST' }));

export const fetchReports = async () => data(await apiRequest('/api/admin/reports')) ?? [];
export const resolveReports = async (puzzleId, action) =>
  data(await apiRequest(`/api/admin/reports/puzzles/${id(puzzleId)}`, { method: 'POST', body: { action } }));

export const fetchDaily = async () => data(await apiRequest('/api/admin/daily')) ?? [];
export const swapDaily = async (date, puzzleId) =>
  data(await apiRequest(`/api/admin/daily/${id(date)}`, { method: 'PUT', body: { puzzle_id: puzzleId } }));
export const moveDaily = async (date, direction) =>
  data(await apiRequest(`/api/admin/daily/${id(date)}/move`, { method: 'POST', body: { direction } }));

export const approvePuzzle = async (puzzleId) => data(await apiRequest(`/api/admin/puzzles/${id(puzzleId)}/approve`, { method: 'POST' }));
export const rejectPuzzle = async (puzzleId) => data(await apiRequest(`/api/admin/puzzles/${id(puzzleId)}/reject`, { method: 'POST' }));

/** The whole admin API, for screens to take as a prop (tests pass fakes). */
export const adminApi = {
  overview: fetchOverview,
  log: fetchLog,
  players: fetchPlayers,
  player: fetchPlayer,
  updatePlayer,
  suspend: suspendPlayer,
  unsuspend: unsuspendPlayer,
  reports: fetchReports,
  resolveReports,
  daily: fetchDaily,
  swapDaily,
  moveDaily,
  approve: approvePuzzle,
  reject: rejectPuzzle,
};
