// Team competitions (Trivia-BE CompetitionController). Anyone may look;
// playing needs an account. A player picks one of the competition's groups
// (locked once they start), then plays the same puzzles as everyone, once,
// each puzzle on the server's clock (the timed challenge engine).
//
//   GET  /api/competitions                              -> { data: [summary] }
//   GET  /api/competitions/{code}?group={id}            -> { data: competition }
//   POST /api/competitions/{code}/group {group_id}      -> { data: competition }
//   POST /api/competitions/{code}/play                  -> { data: competition }
//   POST /api/competitions/{code}/rounds/{n}/start      -> { data: round }
//   POST /api/competitions/{code}/rounds/{n}/check {tile_ids} -> { data: outcome }
//   POST /api/competitions/{code}/rounds/{n}/end        -> { data: outcome }
//   GET  /api/badges                                    -> { data: [badge] }
import { ApiError, apiRequest } from './client';
import { toChallengeRound, toOutcome } from './challenges';
import { toXpEntry } from '../xp/xp';

const path = (code, rest = '') => `/api/competitions/${encodeURIComponent(code)}${rest}`;
const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const time = (iso) => (iso ? Date.parse(iso) : NaN);

const toGroup = (g) => (g ? { id: Number(g.id), type: g.type, name: g.name, fullName: g.full_name ?? g.name } : null);

function toRow(r) {
  return {
    group: toGroup(r.group),
    rank: num(r.rank),
    score: Number(r.score) || 0,
    timeMs: Number(r.time_ms) || 0,
    players: Number(r.players) || 0,
    qualified: r.qualified === true,
    needs: Number(r.needs) || 0,
    top: (r.top ?? []).map((p) => ({
      rank: Number(p.rank) || 0,
      userId: Number(p.user_id),
      name: p.name,
      points: Number(p.points) || 0,
      solved: Number(p.solved) || 0,
      timeMs: Number(p.time_ms) || 0,
    })),
  };
}

function toPlay(p) {
  if (!p) return null;
  return {
    score: Number(p.score) || 0,
    solved: Number(p.solved) || 0,
    finished: p.finished === true,
    roundsPlayed: Number(p.rounds_played) || 0,
    nextRound: p.next_round ?? null,
    current: p.current ? toChallengeRound(p.current) : null,
    gameXp: p.game_xp ? toXpEntry(p.game_xp) : null,
  };
}

export const toBadge = (b) => ({ kind: b.kind, label: b.label, competition: b.competition ?? null, awardedAt: b.awarded_at ?? null });

function toSummary(c, receivedAt) {
  const serverNow = time(c.server_time);
  return {
    code: c.code,
    name: c.name,
    type: c.type,
    status: c.status,
    startsAt: time(c.starts_at),
    endsAt: time(c.ends_at),
    clockOffset: Number.isNaN(serverNow) ? 0 : serverNow - receivedAt,
    // Only when the competition has a prize: otherwise players see nothing about prizes.
    prize: c.prize ?? null,
    prizeWinners: num(c.prize_winners),
    prizeContact: c.prize_contact ?? null,
    sponsor: c.sponsor ? { name: c.sponsor.name ?? null, logoUrl: c.sponsor.logo_url ?? null } : null,
    winner: toGroup(c.winner),
    url: c.url ?? null,
    groupsCount: Number(c.groups_count) || 0,
    players: Number(c.players) || 0,
    myGroup: toGroup(c.my_group),
  };
}

export function toCompetition(body, receivedAt = Date.now()) {
  const c = body?.data ?? body;
  if (!c || typeof c.code !== 'string') throw new Error('Unexpected response from the server.');
  const me = c.me;
  return {
    ...toSummary(c, receivedAt),
    categories: c.categories ?? [],
    puzzles: Number(c.puzzles) || 0,
    seconds: Number(c.seconds) || 0,
    topN: Number(c.top_n) || 0,
    minPlayers: Number(c.min_players) || 0,
    resultsFinal: c.results_final === true,
    cancelledReason: c.cancelled_reason ?? null,
    groups: (c.groups ?? []).map(toGroup),
    table: (c.table ?? []).map(toRow),
    focus: c.focus ? toRow(c.focus) : null,
    me: me
      ? {
          isGuest: me.is_guest === true,
          group: toGroup(me.group),
          locked: me.locked === true,
          disqualified: me.disqualified === true,
          counted: me.counted !== false,
          notCounted: me.not_counted ?? null,
          score: me.score
            ? { points: Number(me.score.points) || 0, solved: Number(me.score.solved) || 0, timeMs: Number(me.score.time_ms) || 0, finished: me.score.finished === true }
            : null,
          play: toPlay(me.play),
          inviteUrl: me.invite_url ?? null,
          badge: me.badge ? toBadge(me.badge) : null,
        }
      : null,
  };
}

const notFound = (err) => {
  if (err instanceof ApiError && err.status === 404) throw new ApiError("We couldn't find that competition. Check the link.", 404);
  throw err;
};

export async function fetchCompetitions(options = {}) {
  const body = await apiRequest('/api/competitions', options);
  const now = Date.now();
  return (body?.data ?? []).map((c) => toSummary(c, now));
}

export async function fetchCompetition(code, { group, ...options } = {}) {
  const query = group ? `?group=${encodeURIComponent(group)}` : '';
  return toCompetition(await apiRequest(path(code, query), options).catch(notFound));
}

export async function chooseCompetitionGroup(code, groupId, options = {}) {
  return toCompetition(await apiRequest(path(code, '/group'), { ...options, method: 'POST', body: { group_id: Number(groupId) } }));
}

export async function enterCompetition(code, options = {}) {
  return toCompetition(await apiRequest(path(code, '/play'), { ...options, method: 'POST' }));
}

export async function startCompetitionRound(code, number, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/start`), { ...options, method: 'POST' });
  return toChallengeRound(body?.data ?? body);
}

export async function checkCompetitionRound(code, number, tileIds, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/check`), { ...options, method: 'POST', body: { tile_ids: tileIds } });
  return toOutcome(body, Number(number));
}

export async function endCompetitionRound(code, number, options = {}) {
  return toOutcome(await apiRequest(path(code, `/rounds/${Number(number)}/end`), { ...options, method: 'POST' }), Number(number));
}

export async function fetchBadges(options = {}) {
  const body = await apiRequest('/api/badges', options);
  return (body?.data ?? []).map(toBadge);
}
