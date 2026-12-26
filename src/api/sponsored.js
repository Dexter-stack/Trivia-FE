// Sponsored games (Trivia-BE SponsoredGameController). Anyone may look;
// playing needs an account. "Open window": one attempt per account, any
// time between the start and the end, each puzzle on the server's clock
// (the timed challenge engine). Invite games open only from their link.
//
//   GET  /api/sponsored                                -> { data: [summary] }  (public games only)
//   GET  /api/sponsored/{code}                         -> { data: game }
//   POST /api/sponsored/{code}/opened                  -> 204 (page opens, for the brand report)
//   GET  /api/sponsored/{code}/visit                   -> 302 to the brand's site (counts the click)
//   POST /api/sponsored/{code}/play                    -> { data: game }
//   POST /api/sponsored/{code}/rounds/{n}/start        -> { data: round }
//   POST /api/sponsored/{code}/rounds/{n}/check {tile_ids} -> { data: outcome }
//   POST /api/sponsored/{code}/rounds/{n}/end          -> { data: outcome }
import { ApiError, apiBaseUrl, apiRequest } from './client';
import { toChallengeRound, toOutcome } from './challenges';
import { toXpEntry } from '../xp/xp';

const path = (code, rest = '') => `/api/sponsored/${encodeURIComponent(code)}${rest}`;
const time = (iso) => (iso ? Date.parse(iso) : NaN);
const num = (v) => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const HEX = /^#[0-9A-F]{6}$/i;

/** The brand as players see it (never the contact). A colour that isn't #RRGGBB is dropped. */
export const toBrand = (b) =>
  b ? { name: b.name ?? '', logoUrl: b.logo_url ?? null, colour: HEX.test(b.colour ?? '') ? b.colour : null, hasWebsite: b.has_website === true } : null;

/** The prize, or null: when a game has none, players see nothing about prizes. */
export const toPrize = (g) => (g?.prize ? { text: g.prize, winners: num(g.prize_winners), contact: g.prize_contact ?? null } : null);

const toRow = (r) => ({
  rank: num(r.rank),
  userId: Number(r.user_id),
  name: r.name,
  solved: Number(r.solved) || 0,
  timeMs: Number(r.time_ms) || 0,
  finished: r.finished === true,
});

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

export function toSponsoredSummary(g, receivedAt = Date.now()) {
  const serverNow = time(g.server_time);
  return {
    code: g.code,
    title: g.title,
    type: g.type,
    status: g.status,
    message: g.message ?? null,
    startsAt: time(g.starts_at),
    endsAt: time(g.ends_at),
    clockOffset: Number.isNaN(serverNow) ? 0 : serverNow - receivedAt,
    puzzles: Number(g.puzzles) || 0,
    seconds: Number(g.seconds) || 0,
    prize: toPrize(g),
    brand: toBrand(g.brand),
    players: Number(g.players) || 0,
    playerLimit: num(g.player_limit),
    full: g.full === true,
    url: g.url ?? null,
  };
}

export function toSponsored(body, receivedAt = Date.now()) {
  const g = body?.data ?? body;
  if (!g || typeof g.code !== 'string') throw new Error('Unexpected response from the server.');
  const me = g.me;
  return {
    ...toSponsoredSummary(g, receivedAt),
    rules: g.rules ?? null,
    resultsFinal: g.results_final === true,
    cancelledReason: g.cancelled_reason ?? null,
    board: (g.board ?? []).map(toRow),
    me: me
      ? {
          isGuest: me.is_guest === true,
          entered: me.entered === true,
          counted: me.counted !== false,
          notCounted: me.not_counted ?? null,
          score: me.score ? { rank: num(me.score.rank), solved: Number(me.score.solved) || 0, timeMs: Number(me.score.time_ms) || 0, finished: me.score.finished === true } : null,
          play: toPlay(me.play),
        }
      : null,
  };
}

const notFound = (err) => {
  if (err instanceof ApiError && err.status === 404) throw new ApiError("We couldn't find that game. Check the link.", 404);
  throw err;
};

export async function fetchSponsoredGames(options = {}) {
  const body = await apiRequest('/api/sponsored', options);
  const now = Date.now();
  return (body?.data ?? []).map((g) => toSponsoredSummary(g, now));
}

export async function fetchSponsored(code, options = {}) {
  return toSponsored(await apiRequest(path(code), options).catch(notFound));
}

export async function enterSponsored(code, options = {}) {
  return toSponsored(await apiRequest(path(code, '/play'), { ...options, method: 'POST' }));
}

export async function startSponsoredRound(code, number, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/start`), { ...options, method: 'POST' });
  return toChallengeRound(body?.data ?? body);
}

export async function checkSponsoredRound(code, number, tileIds, options = {}) {
  const body = await apiRequest(path(code, `/rounds/${Number(number)}/check`), { ...options, method: 'POST', body: { tile_ids: tileIds } });
  return toOutcome(body, Number(number));
}

export async function endSponsoredRound(code, number, options = {}) {
  return toOutcome(await apiRequest(path(code, `/rounds/${Number(number)}/end`), { ...options, method: 'POST' }), Number(number));
}

/** Fire and forget: the page was opened (counted once a day per visitor). */
export function markSponsoredOpened(code) {
  Promise.resolve()
    .then(() => apiRequest(path(code, '/opened'), { method: 'POST' }))
    .catch(() => {});
}

/** "Visit [brand]": the server counts the click, then sends the player to the brand's site. */
export const sponsoredVisitUrl = (code) => `${(apiBaseUrl() || '').replace(/\/+$/, '')}${path(code, '/visit')}`;
