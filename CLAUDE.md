# FRONTEND.md: Rebus Multiplayer Trivia (React SPA on Vercel)

Put this file in the root of the frontend repo (rename to CLAUDE.md so Claude Code reads it automatically).

## Project
Kahoot-style multiplayer Rebus & Sentence Builder trivia game. Hosts log in; players join with a game PIN and a display name, no account needed. This repo is the React (Vite) SPA hosted on Vercel. It talks to a separate Laravel API (api.<domain>) and a Laravel Reverb WebSocket server (ws.<domain>).

## Roles
- **Admin host** (`user.is_admin`): creates rooms, picks the number of rounds, and starts the match. The admin runs the game but does NOT play: not a player, no score, not on the scoreboard, doesn't take one of the 20 slots.
- **Player** (everyone else): joins a room with its game PIN and plays. Players cannot create or start rooms.
- **Guest player**: joins with the game PIN plus a display name, without an account (`POST /api/rooms/{code}/guest`, no auth header). The returned token (`user.is_guest: true`) becomes the session and works only for that room: `/join` (rejoin), `/state`, `/answer`, `/leave` and channel auth. It cannot create rooms or join another room; to play another room, join as a guest again. Display names are unique per room (case-insensitive) and max 20 characters. Players with accounts can still log in and play.
- An admin who joins someone else's room by code plays in it like any player.
- A match needs at least one player before the host can start it.

## Stack
- React + Vite, mobile-first
- Laravel Echo + pusher-js (Reverb uses the Pusher protocol)
- Auth: Sanctum API token (stored securely, sent as `Authorization: Bearer`), from `POST /api/login` (hosts, account holders) or `POST /api/rooms/{code}/guest` (guests)
- Env vars (Vercel): `VITE_API_URL`, `VITE_REVERB_HOST`, `VITE_REVERB_PORT`, `VITE_REVERB_KEY`, `VITE_REVERB_SCHEME`

## Game rules (must implement)
1. Each round shows a badge ("Target Word" or "Complete Sentence"), the Category/Clue, and a scrambled bank of clickable tiles.
2. Tile types: object emojis, single letters, numbers, full words.
3. Players click tiles from the bank into an answer bar; click a placed tile to remove it.
4. Rebus rules on object tiles:
   - Letter swap: a caption under the tile like `X=N` means take the object's word and replace X with N (BOX with X=N becomes BON).
   - Letter drop: one apostrophe before a tile drops the first letter ('EAR gives AR). One apostrophe after drops the last letter; two after drop the last two (WEB'' gives W).
5. Buttons: Check Answer, Hint (explains every emoji and symbol), Clear, "How to Read Rebus Clues" guide modal.
6. Scoring: +60 per solved round; in multiplayer add a speed bonus (server-calculated).
7. Style: black-and-white outlined cards, bracketed title `[ REBUS PUZZLE GAME ]`, total score with a star, category line, large emojis with small rule captions.

## Round data (single-player mode and local dev)
JSON file, at least 12 varied rounds mixing pure rebus words (RIBBON, WEAR, ACTOR) and mixed emoji/number/word sentences (Once in a blue moon, Earth takes 365 days to orbit the Sun., Water is made of 2 H atoms and 1 O atom.).
Round shape: `{ id, mode: "word"|"sentence", category, tiles: [{ id, type, display, rule?, hint }], solution: [tileIds] }`.
In multiplayer the client must NOT have solutions. It submits its tile order to the server and gets a result back.

## Multiplayer screens
- Join (front page, for signed-out visitors and guests): Game PIN + Your name → Join, with a "Host login" link. A room link or QR code opened while signed out lands here with the PIN filled in. A taken name shows under the name field.
- Login (hosts and account holders). Home: admins see "Host a match" (rounds picker + create room); account holders can join by code.
- Lobby: game PIN, player list (max 20, host not included). Only the host sees Start, disabled until a player joins.
- Race round (players): synced puzzle, server-deadline countdown, answer bar, Check.
- Host round view (admin): the same puzzle and countdown, live "N of M solved" and scoreboard; no answer bar, no Check, no score.
- Live scoreboard between rounds
- Final results and leaderboard. "Play Again" (new room) is for admins only.

## Realtime contract
Join presence channel `room.{code}`. Events: `PlayerJoined`, `PlayerLeft`, `MatchStarted`, `RoundStarted` (puzzle + server deadline), `AnswerResult`, `ScoreboardUpdated`, `RoundEnded`, `MatchEnded`. On reconnect, call the state sync endpoint (`GET /api/rooms/{code}/state`) and rebuild the UI from it.
Players re-join first (`POST /api/rooms/{code}/join`, idempotent), then fetch state. The admin host never calls `/join` (the server answers 422 for the host) or `/answer` and `/leave` (403): it only reads `/state`, whose `me.is_host` / `me.is_player` say which view to show. The host may subscribe to the presence channel; its member info has `is_host: true`.

## Rules for Claude Code
- Plan first, then build. Keep components small and tested.
- Never trust the client for score or correctness.
- Never trust the client for roles either: hide admin UI from players, but the server enforces who may create, start, join and answer.
- Do not commit `.env` files or tokens.

## Build order
1. Single-player game (all 12+ rounds, all buttons, guide modal).
2. Swap the answer-check function for the server call.
3. Auth, lobby, Echo connection.
4. Synced race rounds, scoreboard, results.
5. Reconnect handling, polish, Vercel deploy and env vars.

## Starter prompts
**Step 1:** "Read FRONTEND.md. Plan, then build the single-player game as a React + Vite app with a JSON rounds file of at least 12 rounds. Put answer checking behind a function so it can later call the server."

**Step 3-4:** "Read FRONTEND.md. Add Laravel Echo, login with Sanctum tokens, the lobby (create/join by code, 20 max), the synced race round with a countdown driven by the server deadline, the live scoreboard and the results screen. Use the realtime contract in this file."

**Step 5:** "Read FRONTEND.md. Add reconnect handling via the state endpoint, loading and error states, and give me the exact Vercel env vars and deploy steps."
