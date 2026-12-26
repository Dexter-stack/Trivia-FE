// "Report puzzle" and share taps (Trivia-BE ReportController, ShareEventController).
// A report names the round the player saw, never a puzzle id:
//   POST /api/reports        {mode: room|solo|daily|challenge, code?, game_id?, number?, date?, reason, note?}
//                            -> 201 { data: { received, already_reported } }
//   POST /api/events/share   {kind: daily|challenge|room} -> 204
import { apiRequest } from './client';

export const REPORT_REASONS = [
  { value: 'wrong_answer', label: 'The answer is wrong' },
  { value: 'confusing', label: "It's confusing" },
  { value: 'typo', label: 'Typo or spelling' },
  { value: 'offensive', label: "It's offensive" },
  { value: 'other', label: 'Something else' },
];

/** context: { mode: 'solo', gameId, number } | { mode: 'daily', date } | { mode: 'room'|'challenge', code, number } */
export async function submitReport(context, reason, note = '') {
  const body = { mode: context.mode, reason };
  if (context.code) body.code = context.code;
  if (context.gameId) body.game_id = context.gameId;
  if (context.number != null) body.number = Number(context.number);
  if (context.date) body.date = context.date;
  if (note.trim()) body.note = note.trim();
  const res = await apiRequest('/api/reports', { method: 'POST', body });
  return { alreadyReported: res?.data?.already_reported === true };
}

/**
 * Count a Share or Copy tap for the admin overview (a sponsored game's also
 * names the game, for its brand report). Fire and forget: never fails the UI.
 */
export function trackShare(kind, code = null) {
  Promise.resolve()
    .then(() => apiRequest('/api/events/share', { method: 'POST', body: code ? { kind, code } : { kind } }))
    .catch(() => {});
}
