# Backend contract: what the React client expects from Trivia-BE

This file lists what the frontend (Trivia-FE) already calls and listens for. Items marked **Exists** or **Built** are in Trivia-BE and only need to keep working as described here. One item remains: locking CORS down before launch.

On the frontend, all server payload shapes are handled in one file, `src/multiplayer/adapters.js`. Login is in `src/api/auth.js`. If the backend chooses a different shape, tell the frontend so it can change those files.

## Summary

| # | Item | Status |
|---|------|--------|
| 1 | `POST /api/login`, `POST /api/logout` | Built in Trivia-BE ✓ |
| 2 | `GET /api/user` | Exists ✓ |
| 3 | Room endpoints: create, join, **leave**, start, answer | Exists ✓ (join must stay idempotent) |
| 4 | Broadcasting auth at `/api/broadcasting/auth` with Sanctum | Built ✓ |
| 5 | Presence channel `room.{code}` | Built ✓ |
| 6 | The 8 broadcast events | Built ✓ (the frontend now follows the backend's payloads, see §5) |
| 7 | Round timer jobs | Built ✓ |
| 8 | CORS for the Vercel domain | **To do**: no `config/cors.php` yet, so Laravel's default allows every origin |
| 9 | `GET /api/rooms/{code}/state` | Built ✓ (shape in §8) |
| 10 | `GET /api/leaderboard` | Built in Trivia-BE; not used by the frontend yet |

## General conventions

- Every response is JSON. Error responses have the shape `{ "message": "..." }`, and the frontend shows `message` to the player as is. A 422 can also include Laravel's `errors` object.
- User ids must be the same value everywhere: `GET /api/user` → `id`, room `host_id`, player `user_id`, presence member `id`, and event `user_id`. The frontend compares them to find "you" and the host.
- Room codes are uppercase. The frontend always sends and subscribes with the uppercase code.
- Timestamps are ISO 8601 with milliseconds, which is what Carbon's `toISOString()` gives.
- Responses can be wrapped in `data` (the JsonResource default) or unwrapped; the frontend accepts both.

---

## 1. Auth: Built

Sanctum API tokens. The frontend sends `Authorization: Bearer <token>` on every request.

### `POST /api/login` (no auth)

Request:
```json
{ "email": "ann@example.com", "password": "secret", "device_name": "web" }
```

Success (200):
```json
{ "token": "1|abc...", "user": { "id": 1, "name": "Ann", "email": "ann@example.com" } }
```
- `token` is the plain-text Sanctum token from `$user->createToken($request->device_name)->plainTextToken`.
- `user` must contain at least `id` and `name`. If `user` is left out, the frontend calls `GET /api/user` to get it.

Failure:
- 422 with Laravel validation errors, for example `{ "message": "...", "errors": { "email": ["These credentials do not match our records."] } }`. The frontend shows the message and the error for each field.
- 401 also works; the frontend shows "Wrong email or password."
- Recommended: throttle this route, for example `throttle:5,1`.

### Guest identity, sign-up and Google sign-in

- **One saved token.** The browser keeps one token (`rebus.token`). For a guest (`user.is_guest: true`) that token is the guest identity.
- **Guest joins.** It goes with every `POST /api/rooms/{code}/guest`. The server answers 200 with `token: null` (keep the saved one) and renames the guest. With no saved token it answers 201 with a new token. Nicknames are 2 to 16 characters, checked on the client before sending. Server errors on `errors.name` (taken, not allowed) show under the field.
- **Signing up or in from a guest session.** `POST /api/register` `{ name, email, password, password_confirmation }`, `POST /api/login` and `POST /api/auth/google` `{ credential }` are sent with the guest token as Bearer when the session is a guest, and with no auth header otherwise. All three answer `{ data: { token, user, guest: null | { upgraded: true } | { merged: {...} } } }`. The frontend replaces the guest token with `data.token` and reconnects the socket.
- **Google.** The button uses Google Identity Services and only appears when `VITE_GOOGLE_CLIENT_ID` is set. A 503 "Google sign-in is not configured." shows under the button.
- **Hosting.** Any host, playing or not, loads the room from `/state` only and never calls `/join` (422 for the host). Start shows only when `room.host_id` is me. In the lobby the host's Leave calls `/leave` after a confirm. `HostChanged` updates the host and shows "you're the host now" or "X is hosting now". `RoomClosed` shows "The host left: this room has closed".
- **Answer reveal.** `RoundEnded.answer` `{ text, tile_ids, explanation, fun_fact|null }` (also `/state` `answer` during the intermission) shows to everyone: "The answer was …", the tiles in order, the explanation, and "Fun fact: …" when there is one. The client only falls back to `/state` for a host when the event has no answer.
- **Admin puzzles** (`/admin/puzzles`, admins only): list with difficulty, status and search filters and pages; create; edit. Edits send only the fields that changed, and `answer_tiles` with `decoys` together. 422 `errors.<field>` (including `answer_tiles.N.value`) show next to the field; 409 (tiles in a live round) shows as a message. Untick Active to retire a puzzle.
- **XP and levels** (accounts only, separate from match points; `src/xp/xp.js` maps the shapes). `RoundEnded.xp` (that round) and `MatchEnded.xp` (the whole game, finish bonus included) list one entry per player: `{ user_id, eligible, xp_earned, breakdown: { correct_answer, speed_bonus, streak_bonus, game_finished }, new_total, level, xp_into_level, xp_for_next_level, level_up, message }`. Guests: `eligible: false`, numbers null, `message` "Sign up to save your XP". `/state` `xp` is the same list (the round's in the intermission, the game's when finished, else null) and `me.xp` is the viewer's profile `{ eligible, total_xp, level, xp_into_level, xp_for_next_level, message }`, also on `user.xp` from login, register, Google and `GET /api/user`. Progress = `xp_into_level / xp_for_next_level`. The player's own entry shows an XP card on the round and final results and refreshes Home's level card; without `user.xp` Home hides the card.
- **XP leaderboards** (accounts only): `GET /api/leaderboards/weekly` and `/all-time` → `{ data: { period, timezone, starts_at, resets_at, entries: [{ rank, user_id, name, xp, level }], me: { rank|null, ... } } }`. Shown as the Weekly XP (default) and All-time XP tabs next to Points (`/leaderboard?board=weekly|all-time|points`).
- **Account-only features.** A 403 with `code: "account_required"` (today: `GET /api/leaderboard` and the XP leaderboards) shows the "Sign up" prompt instead of an error. Guests also see that prompt on the final results; after signing up they return to the same page.

### `POST /api/logout` (auth)

Revokes the current token with `$request->user()->currentAccessToken()->delete()`. Return 204 or 200. The frontend drops its token whether or not this call succeeds.

### `GET /api/user` (auth): Exists

Returns the signed-in user with at least `id` and `name`. The frontend calls this on page load to check a saved token. **A 401 signs the user out**, and so does a 401 from any other authenticated request.

---

## 2. Room endpoints: Exists

These return `RoomResource` as currently built:

```json
{
  "data": {
    "code": "ABC234",
    "status": "lobby",
    "host_id": 1,
    "max_players": 20,
    "rounds_total": 10,
    "round_seconds": 30,
    "players": [{ "user_id": 1, "name": "Ann", "score": 0, "connected": true }],
    "current_round": { "...RoundResource, only while playing..." }
  }
}
```

`RoundResource` must keep these fields. The countdown depends on `ends_at` and `server_time`, and the solution must never be included:

```json
{
  "number": 1,
  "starts_at": "2026-12-17T17:00:00.000Z",
  "ends_at": "2026-12-17T17:00:30.000Z",
  "server_time": "2026-12-17T17:00:00.120Z",
  "puzzle": {
    "mode": "target_word",
    "category": "Everyday",
    "prompt": null,
    "tiles": [{ "id": "k3x9qa", "type": "emoji", "value": "🐻" }]
  }
}
```
- `mode` is `target_word` or `complete_sentence`.
- `type` is `emoji`, `letter`, `number` or `word`.

| Endpoint | Frontend use |
|---|---|
| `POST /api/rooms` | Create button (any signed-in member or admin; guests get 403 `account_required`). Sends `play` from the "I'll play too" box (members default on, admins off). The room has `host {id,name}`, `join_url` (shown with a copy button and QR code to the host) and `players[].is_guest` (a "guest" tag in the lobby). Optional body `{ "rounds", "difficulty": "beginner" \| "standard" \| "mixed" }`; the picker defaults to Beginner and caps rounds at 15 / 15 / 30. Expects 201 with the room, which includes `difficulty`. A 422 on `errors.rounds` or `errors.difficulty` shows under the form. Play Again reuses the room's rounds and difficulty. |
| `POST /api/rooms/{code}/guest` | No-login join screen (Game PIN + Your name). **No auth header.** Request: `{ "name" }`. 201: `{ "data": { "token", "user": { id, name, is_admin: false, is_guest: true }, "room" } }`. The token becomes the session; the guest then uses `/join`, `/state`, `/answer`, `/leave` and channel auth for that room only. 404 shows "No game found with that PIN."; 422 `errors.name` shows under the name field (taken, blank, too long); other 422 messages (started, full) and 429 show below the form. |
| `POST /api/rooms/{code}/join` | Join button, **every time the room page loads, and after every WebSocket reconnect.** |
| `POST /api/rooms/{code}/start` | Host's Start button. The response should include `current_round` so the host enters round 1 straight away. |
| `POST /api/rooms/{code}/answer` | Check Answer. Request: `{ "tile_ids": [...] }`. Response: `{ "data": { "round", "correct", "points", "score" } }`. |

**Join must stay idempotent.** An existing player who calls join on a room that is `playing` or `finished` must get the room back, not an error. The frontend uses join to resync state until the `/state` endpoint exists. RoomService already does this; please keep it.

Error messages the frontend shows as they are:
- 404 on any room route: the frontend replaces it with "No room found with that code."
- 422: "This room is full.", "This room has already started.", "This round is closed."
- 409: "You already answered this round correctly."
- 429: rate limit. If the body has no message, the frontend shows "Too many attempts. Slow down a little."

---

## 3. Broadcasting auth: Built

The frontend uses Laravel Echo 2 with `broadcaster: 'reverb'` and `bearerToken`. It sends channel auth to:

```
POST {VITE_API_URL}/api/broadcasting/auth
Authorization: Bearer <token>
```

In `bootstrap/app.php`:

```php
->withBroadcasting(
    __DIR__.'/../routes/channels.php',
    ['prefix' => 'api', 'middleware' => ['api', 'auth:sanctum']],
)
```

If you put the route somewhere else, tell the frontend: `authEndpoint` is set in `src/realtime/echo.js`.

## 4. Presence channel `room.{code}`: Built

`routes/channels.php`:

```php
Broadcast::channel('room.{code}', function (User $user, string $code) {
    $room = Room::where('code', strtoupper($code))->first();

    return $room && $room->hasPlayer($user)
        ? ['id' => $user->id, 'name' => $user->name]
        : false;
});
```

- The member data must include `id`. The frontend uses `here`, `joining` and `leaving` for the online dots in the lobby.
- If auth is refused, the frontend shows "Could not join the live room. Try reloading."

---

## 5. Broadcast events: Built

### Naming

Trivia-BE sets `broadcastAs()` to the bare class name. So the frontend listens with a leading dot (`.RoundStarted`) in `src/realtime/roomChannel.js`. **If you remove `broadcastAs()`, the frontend stops receiving every event.** Tell the frontend first.

### Payloads (as built in Trivia-BE)

All player lists are `GamePayloads::player()` arrays: `{ user_id, name, score, connected }`.

| Event | `broadcastWith()` | How the frontend uses it |
|---|---|---|
| `PlayerJoined` | `{ player, rejoined, players_count }` | Adds or updates the player in the list. |
| `PlayerLeft` | `{ user_id, removed, host_id, players_count }` | Removes the player if `removed`, otherwise marks them offline. Updates the host, so the Start button moves to the new host. |
| `MatchStarted` | `{ rounds_total, round_seconds, scoreboard }` | Switches to "first round is coming" and merges the scoreboard. |
| `RoundStarted` | `{ rounds_total, round: RoundResource }` | Shows the puzzle. The countdown uses `round.ends_at` and `round.server_time`. |
| `AnswerResult` | `{ round, user_id, name, correct, points }` (correct answers only) | Updates the "N players have solved it" count. |
| `ScoreboardUpdated` | `{ scoreboard }` | Merges scores. |
| `RoundEnded` | `{ round, is_last_round, next_round_at, results, scoreboard }` | Shows the between-rounds screen: your result from `results`, and "Next round in Ns" or "Final results in Ns" from `next_round_at`. |
| `MatchEnded` | `{ scoreboard, winner_ids }` | Results screen. Winners come from `winner_ids`; an empty list shows "No one scored this time." |

Rules the frontend relies on:
- **Never put a solution, hint or `tile_ids` in any event.** `AnswerResult` goes to everyone.
- `round` in `AnswerResult` and `RoundEnded` is the round **number**, not a database id.
- Round numbers only go up. The frontend ignores a `RoundStarted` with a lower number than the current round, or a repeat of it.
- `next_round_at` has no `server_time` next to it, so the frontend reuses the clock offset from the last `RoundStarted`.

### 409 on answer

When a player who already solved the round submits again (typically after reloading the page), the frontend shows the 409 as "You already solved this round ✓", not as an error. Keep the status code at 409.

## 6. Round timers: Built

Today nothing ends a round, so players reach "Time's up" and stay on that screen. What the frontend needs:

1. When a round opens, broadcast `RoundStarted` and dispatch a delayed job for `ends_at`.
2. At `ends_at`, the job ends the round and broadcasts `RoundEnded`, plus `ScoreboardUpdated` if not already sent.
3. **Leave a gap of about 5 seconds** before the next round, so players see the live scoreboard. Then call `startNextRound()`. Set `starts_at` to the moment the round actually opens, and broadcast `RoundStarted` at that same moment.
4. When there are no more rounds, `finish()` broadcasts `MatchEnded`.

The jobs must be idempotent. If the round is no longer the room's current open round, the job should do nothing, because a retried job must not skip a round.

---

## 7. CORS and environment: To do

`config/cors.php`:

```php
'paths' => ['api/*'],
'allowed_origins' => [env('FRONTEND_URL')],   // e.g. https://rebus.vercel.app; add http://localhost:5173 for dev
'allowed_methods' => ['GET', 'POST'],
'allowed_headers' => ['Authorization', 'Content-Type', 'Accept', 'X-Socket-ID'],
'supports_credentials' => false,              // bearer tokens, not cookies
```

`/api/broadcasting/auth` falls under `api/*`, so this config covers it.

How the frontend's Vercel env vars map to the backend's Reverb settings:

| Frontend (Vercel) | Backend value |
|---|---|
| `VITE_API_URL` | `https://api.<domain>` (no trailing `/api`) |
| `VITE_REVERB_APP_KEY` | `REVERB_APP_KEY` |
| `VITE_REVERB_HOST` | `ws.<domain>` |
| `VITE_REVERB_PORT` | `443` (behind Nginx with SSL) |
| `VITE_REVERB_SCHEME` | `https` |

---

## 8. `GET /api/rooms/{code}/state`: Built

Built in Trivia-BE as `RoomStateService`. It requires `auth:sanctum` and room membership (403 otherwise), and has no side effects.

**When the frontend calls it:**
- **On every room page load,** right after `POST /join`. Join makes the user a member and marks them connected, but it can't tell a live round from an intermission or a round that ended early.
- **On every WebSocket reconnect,** because events sent while the socket was down are lost. Reconnects never call join again.

If the state call fails on page load, the frontend shows the join result with a "Could not refresh the room" banner and a Retry button.

**Response** (`src/multiplayer/adapters.js` → `toRoomState`):

```json
{
  "data": {
    "phase": "lobby | round | intermission | finished",
    "room": { "code", "status", "host_id", "max_players", "rounds_total", "round_seconds" },
    "players": [{ "user_id", "name", "score", "connected" }],
    "round": "RoundResource while phase is round or intermission, otherwise null",
    "round_results": [{ "user_id", "correct", "points" }],
    "next_round_at": "ISO time while phase is intermission, otherwise null",
    "winner_ids": [1],
    "answer": "{ text, tile_ids } for the admin host after a round ends, otherwise null",
    "me": { "user_id", "is_host", "score", "connected", "answered_correctly", "round_points", "attempts" },
    "server_time": "ISO time"
  }
}
```

What the frontend relies on:
- **The server's `phase` decides which screen shows.** A round can end early (everyone solved it) while `ends_at` is still in the future, so the client never guesses from the clock.
- `intermission` → the between-rounds screen. It uses `round.number`, `next_round_at` and `round_results`, and highlights everyone with `correct: true`. "Final results in Ns" shows when `round.number >= rounds_total`.
- `me.answered_correctly` with `me.round_points` → the round opens as "You already solved this round ✓ +N", with the board locked.
- `answer` (requested, not yet confirmed) → the host's "The answer was" card between rounds: `text` in large type and the round's tiles in `tile_ids` order. Send it only when `me.is_host` and the round has ended (`intermission`, or `finished` after the last round); `null` for players and during a live round. It is never put in a broadcast event. The host fetches `/state` when `RoundEnded` arrives. If `answer` is missing or null, the card is left out.
- `players` is read in place of `room.players`, which is absent here.
- A snapshot with a lower round number than one the client already got by event is ignored, so a slow response can't roll the screen back.

**Keep the shape stable.** If a field is renamed or moved, `toRoomState` has to change with it.

## 9. Later

- `GET /api/leaderboard` exists in Trivia-BE, but the frontend doesn't show a global leaderboard yet. Results show the room's final standings.

## Acceptance checklist

- [ ] Logging in returns a token. `GET /api/user` with that token returns the same `id` the room endpoints use.
- [ ] Logging out revokes the token, and the next request returns 401.
- [ ] A room member can join presence channel `room.ABC234`. A non-member is refused with 403.
- [ ] Two browsers in the same lobby see each other appear (`PlayerJoined` and presence).
- [ ] Start → everyone gets `MatchStarted` and `RoundStarted` with tiles, but no solution.
- [ ] A correct answer → that player gets points over HTTP, and everyone gets `AnswerResult` and `ScoreboardUpdated`.
- [ ] At `ends_at` → `RoundEnded`, about a 5 s gap, then `RoundStarted` for the next number.
- [ ] After the last round → `MatchEnded` with final scores.
- [ ] Reloading the page mid-round puts the player back in the live round with the right countdown. If they had already solved it, they see "already solved".
- [ ] Reloading during the intermission shows "Round N is over" and the next-round countdown.
- [ ] Going offline and back online calls `GET /state` only, not join, and the screen catches up.
- [ ] No response or event anywhere contains `solution`, `hint` or another player's `tile_ids`.
