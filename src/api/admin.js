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
//
// Team competitions and groups:
//   GET   /api/admin/competitions                       -> { data: [row], meta: {types, categories, seconds, …} }
//   POST  /api/admin/competitions {…}                   -> { data: competition }
//   GET   /api/admin/competitions/{id}                  -> { data: competition }
//   PATCH /api/admin/competitions/{id} {…}              -> { data: competition }  (only name, sponsor once live; never the prize)
//   POST  /api/admin/competitions/{id}/duplicate | /reshuffle | /schedule | /cancel {reason}
//   POST  /api/admin/competitions/{id}/logo (multipart logo) · DELETE …/logo
//   GET   /api/admin/competitions/{id}/entries?search   -> { data: { rows, groups } }
//   POST  /api/admin/competitions/{id}/entries/{entry}/disqualify {reason} | /reinstate
//   GET   /api/admin/competitions/{id}/export           -> text/csv
//   GET   /api/admin/groups?type&search&page            -> { data: [group], meta }
//   POST  /api/admin/groups {type, name, parent_id?, state_key?} · PATCH /api/admin/groups/{id}
//   POST  /api/admin/groups/{id}/merge {into_id}
//   POST  /api/admin/groups/import {csv, dry_run?}      -> { data: { created, skipped, errors, rows, saved } } (422 with errors)
// Brands and sponsored games:
//   GET   /api/admin/brands                              -> { data: [brand], meta: {logo_max_kb, logo_max_px} }
//   POST  /api/admin/brands {name, colour?, website?, contact?} · PATCH /api/admin/brands/{id}
//   POST  /api/admin/brands/{id}/logo (multipart logo) · DELETE …/logo
//   GET   /api/admin/sponsored                           -> { data: [row], meta: {categories, seconds, …} }
//   POST  /api/admin/sponsored {…} · GET|PATCH /api/admin/sponsored/{id}
//   POST  /api/admin/sponsored/{id}/duplicate | /reshuffle | /schedule | /start (live) | /cancel {reason}
//   GET   /api/admin/sponsored/{id}/report               -> { data: report }
//   GET   /api/admin/sponsored/{id}/export               -> text/csv
// Prize fields (competitions and sponsored games): has_prize, prize, prize_winners, prize_contact.
import { ApiError, apiBaseUrl, apiRequest } from './client';
import { getToken } from './token';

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

export async function fetchCompetitions() {
  const body = await apiRequest('/api/admin/competitions');
  return { items: body?.data ?? [], meta: body?.meta ?? {} };
}
export const fetchCompetition = async (cid) => data(await apiRequest(`/api/admin/competitions/${id(cid)}`));
export const createCompetition = async (fields) => data(await apiRequest('/api/admin/competitions', { method: 'POST', body: fields }));
export const updateCompetition = async (cid, fields) =>
  data(await apiRequest(`/api/admin/competitions/${id(cid)}`, { method: 'PATCH', body: fields }));
const competitionAction = (action) => async (cid, body) =>
  data(await apiRequest(`/api/admin/competitions/${id(cid)}/${action}`, { method: 'POST', ...(body ? { body } : {}) }));
export const duplicateCompetition = competitionAction('duplicate');
export const reshuffleCompetition = competitionAction('reshuffle');
export const scheduleCompetition = competitionAction('schedule');
export const cancelCompetition = async (cid, reason) => competitionAction('cancel')(cid, { reason });
export const fetchEntries = async (cid, search = '') =>
  data(await apiRequest(`/api/admin/competitions/${id(cid)}/entries${search ? `?search=${id(search)}` : ''}`));
export const disqualifyEntry = async (cid, entryId, reason) =>
  data(await apiRequest(`/api/admin/competitions/${id(cid)}/entries/${id(entryId)}/disqualify`, { method: 'POST', body: { reason } }));
export const reinstateEntry = async (cid, entryId) =>
  data(await apiRequest(`/api/admin/competitions/${id(cid)}/entries/${id(entryId)}/reinstate`, { method: 'POST' }));
export const removeLogo = async (cid) => data(await apiRequest(`/api/admin/competitions/${id(cid)}/logo`, { method: 'DELETE' }));

/** Multipart or file responses, which apiRequest (JSON only) doesn't do. */
async function rawRequest(path, init = {}) {
  const root = (apiBaseUrl() || '').replace(/\/+$/, '');
  const headers = { Accept: init.accept ?? 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${root}${path}`, { method: init.method ?? 'GET', headers, body: init.body });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection.', 0);
  }
  if (!response.ok) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const first = body?.errors ? Object.values(body.errors)[0]?.[0] : null;
    throw new ApiError(first ?? body?.message ?? `Request failed (${response.status}).`, response.status, body?.errors);
  }
  return response;
}

async function postLogo(path, file) {
  const form = new FormData();
  form.append('logo', file);
  return data(await (await rawRequest(path, { method: 'POST', body: form })).json());
}

/** Downloads a CSV (a link can't send the token). */
async function downloadCsv(path, filename) {
  const blob = await (await rawRequest(path, { accept: 'text/csv' })).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const uploadLogo = (cid, file) => postLogo(`/api/admin/competitions/${id(cid)}/logo`, file);
export const downloadResults = (cid, code) => downloadCsv(`/api/admin/competitions/${id(cid)}/export`, `competition-${code}.csv`);

export async function fetchBrands() {
  const body = await apiRequest('/api/admin/brands');
  return { items: body?.data ?? [], meta: body?.meta ?? {} };
}
export const createBrand = async (fields) => data(await apiRequest('/api/admin/brands', { method: 'POST', body: fields }));
export const updateBrand = async (bid, fields) => data(await apiRequest(`/api/admin/brands/${id(bid)}`, { method: 'PATCH', body: fields }));
export const uploadBrandLogo = (bid, file) => postLogo(`/api/admin/brands/${id(bid)}/logo`, file);
export const removeBrandLogo = async (bid) => data(await apiRequest(`/api/admin/brands/${id(bid)}/logo`, { method: 'DELETE' }));

export async function fetchSponsoredGames() {
  const body = await apiRequest('/api/admin/sponsored');
  return { items: body?.data ?? [], meta: body?.meta ?? {} };
}
export const fetchSponsoredGame = async (gid) => data(await apiRequest(`/api/admin/sponsored/${id(gid)}`));
export const createSponsoredGame = async (fields) => data(await apiRequest('/api/admin/sponsored', { method: 'POST', body: fields }));
export const updateSponsoredGame = async (gid, fields) => data(await apiRequest(`/api/admin/sponsored/${id(gid)}`, { method: 'PATCH', body: fields }));
const sponsoredAction = (action) => async (gid, body) =>
  data(await apiRequest(`/api/admin/sponsored/${id(gid)}/${action}`, { method: 'POST', ...(body ? { body } : {}) }));
export const duplicateSponsoredGame = sponsoredAction('duplicate');
export const reshuffleSponsoredGame = sponsoredAction('reshuffle');
export const scheduleSponsoredGame = sponsoredAction('schedule');
/** Live: start it now (players in the lobby play straight away). */
export const startSponsoredGame = sponsoredAction('start');
export const cancelSponsoredGame = async (gid, reason) => sponsoredAction('cancel')(gid, { reason });
export const fetchSponsoredReport = async (gid) => data(await apiRequest(`/api/admin/sponsored/${id(gid)}/report`));
export const downloadSponsoredCsv = (gid, code) => downloadCsv(`/api/admin/sponsored/${id(gid)}/export`, `sponsored-${code}.csv`);
/** Live puzzles matching an answer, for hand-picking. */
export async function searchPuzzles(search) {
  const body = await apiRequest(`/api/admin/puzzles?status=live&search=${id(search)}`);
  return body?.data ?? [];
}

export async function fetchGroups({ type = '', search = '', page: p = 1, perPage = 50 } = {}) {
  const q = new URLSearchParams({ page: String(p), per_page: String(perPage) });
  if (type) q.set('type', type);
  if (search) q.set('search', search);
  return page(await apiRequest(`/api/admin/groups?${q}`));
}
export const createGroup = async (fields) => data(await apiRequest('/api/admin/groups', { method: 'POST', body: fields }));
export const updateGroup = async (gid, fields) => data(await apiRequest(`/api/admin/groups/${id(gid)}`, { method: 'PATCH', body: fields }));
export const mergeGroup = async (gid, intoId) =>
  data(await apiRequest(`/api/admin/groups/${id(gid)}/merge`, { method: 'POST', body: { into_id: Number(intoId) } }));

/** An import with errors comes back as 422 with the same report: return it either way. */
export async function importGroups(csv, dryRun) {
  try {
    return data(await apiRequest('/api/admin/groups/import', { method: 'POST', body: { csv, dry_run: dryRun } }));
  } catch (err) {
    if (err instanceof ApiError && err.status === 422 && err.data?.data?.errors) return err.data.data;
    throw err;
  }
}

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
  competitions: fetchCompetitions,
  competition: fetchCompetition,
  createCompetition,
  updateCompetition,
  duplicateCompetition,
  reshuffleCompetition,
  scheduleCompetition,
  cancelCompetition,
  entries: fetchEntries,
  disqualify: disqualifyEntry,
  reinstate: reinstateEntry,
  uploadLogo,
  removeLogo,
  downloadResults,
  groups: fetchGroups,
  createGroup,
  updateGroup,
  mergeGroup,
  importGroups,
  brands: fetchBrands,
  createBrand,
  updateBrand,
  uploadBrandLogo,
  removeBrandLogo,
  sponsoredGames: fetchSponsoredGames,
  sponsoredGame: fetchSponsoredGame,
  createSponsoredGame,
  updateSponsoredGame,
  duplicateSponsoredGame,
  reshuffleSponsoredGame,
  scheduleSponsoredGame,
  startSponsoredGame,
  cancelSponsoredGame,
  sponsoredReport: fetchSponsoredReport,
  downloadSponsoredCsv,
  searchPuzzles,
};
