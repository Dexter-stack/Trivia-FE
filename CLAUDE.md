# FRONTEND.md: Rebus Multiplayer Trivia (React SPA on Vercel)

Put this file in the root of the frontend repo (rename to CLAUDE.md so Claude Code reads it automatically).

## Project
Kahoot-style multiplayer Rebus & Sentence Builder trivia game. Hosts log in; players join with a game PIN and a display name, no account needed. This repo is the React (Vite) SPA hosted on Vercel. It talks to a separate Laravel API (api.<domain>) and a Laravel Reverb WebSocket server (ws.<domain>).

## Roles
- **Host**: any signed-in member or admin (not guests: 403 `account_required`). Creates a room (`POST /api/rooms {category?, difficulty?, rounds?, seconds?, name?, play?}`), picks a category or Mix (difficulty Beginner, Standard or Mixed applies to Mix only), rounds (5, 10, 15), seconds per round (15, 30, 45) and an optional room name, shares the PIN, `join_url` and QR code, and starts the match. Only the current host (`room.host_id === me`) may start; anyone else gets 403.
  - **Playing host** (`play: true`, the default for members): also a player, with a score, and takes one of the 20 slots. Uses the player lobby (with Start and the share link) and the race round.
  - **Watching host** (`play: false`, the default for admins): runs the game but does NOT play: no score, not on the scoreboard, no slot. Gets the big-screen lobby, the host round view and the answer reveal.
  - **Leaving the lobby**: the host's Leave calls `/leave` after a confirm. Hosting passes to the earliest-joined connected member (never a guest), as it also does when the host is off the presence channel for about 15 s. If no member can take over, the room closes. During a match nothing is handed over: a leaving host is just a disconnected player.
- **Player**: joins a room with its game PIN and plays.
- **Guest player**: joins with the game PIN plus a display name, without an account (`POST /api/rooms/{code}/guest`). The browser keeps one guest identity: the guest's token (`user.is_guest: true`) is the session token, and it is sent with every later guest join. The server then reuses that guest, renames it, and answers `token: null` (keep the saved one). Without a saved token it creates a guest and returns a new token. In a room the guest uses `/join` (rejoin), `/state`, `/answer`, `/leave` and channel auth; `/join` cannot add it to a new room. Display names are 2 to 16 characters, profanity-filtered and unique per room (case-insensitive).
- **Account player**: signs up (`POST /api/register`), logs in (`POST /api/login`) or uses Google (`POST /api/auth/google` with the Google ID token). From a guest session these are sent with the guest token, so the guest's scores move to the account. The guest token then stops working and is replaced by the account's. Account-only features (the points leaderboard and the XP leaderboards) answer guests with 403 `code: "account_required"`, which shows the "Sign up" prompt.
- An admin or member who joins someone else's room plays in it like any player.
- A match needs at least one player (a playing host counts) before the host can start it.

## Stack
- React + Vite, mobile-first
- Laravel Echo + pusher-js (Reverb uses the Pusher protocol)
- Auth: Sanctum API token (stored securely, sent as `Authorization: Bearer`), from `/api/login`, `/api/register` or `/api/auth/google` (accounts, including admin hosts), or from `POST /api/rooms/{code}/guest` (guests)
- Google sign-in: Google Identity Services, shown only when `VITE_GOOGLE_CLIENT_ID` is set (the same client id as the backend's `GOOGLE_CLIENT_ID`)
- Env vars (Vercel): `VITE_API_URL`, `VITE_REVERB_HOST`, `VITE_REVERB_PORT`, `VITE_REVERB_APP_KEY` (the older `VITE_REVERB_KEY` also works), `VITE_REVERB_SCHEME`, and optionally `VITE_GOOGLE_CLIENT_ID` and `VITE_SITE_URL`

## Game rules (must implement)
1. Each round shows a badge ("Target Word" or "Complete Sentence"), the Category/Clue, and a scrambled bank of clickable tiles.
2. Tile types: object emojis, single letters, numbers, full words.
3. Players click tiles from the bank into an answer bar; click a placed tile to remove it.
4. Rebus rules on object tiles:
   - Letter swap: a caption under the tile like `X=N` means take the object's word and replace X with N (BOX with X=N becomes BON).
   - Letter drop: one apostrophe before a tile drops the first letter ('EAR gives AR). One apostrophe after drops the last letter; two after drop the last two (WEB'' gives W).
5. Buttons: Check Answer, Hint (the server's hint: explains the pictures and symbols, never the answer), Give up (single-player: shows the answer, no points), Clear, "How to Read Rebus Clues" guide modal.
6. Scoring: +60 per solved round; in multiplayer add a speed bonus (server-calculated).
   XP (accounts only, separate from points, all server-calculated), shown to players as "stars" (code and API keep "XP"): shown after each round and game with its breakdown (correct answer, speed bonus, streak, finishing the game, fever, boss round), the level with its rank title (JJC, Learner, Sharp, Sabi, Guru, Oga; `rank_title`, `next_rank`), a progress bar (`xp_into_level / xp_for_next_level`), "Level up!" and a "New rank" toast on `rank_up`. Guests earn none and see the server's "Sign up to save your stars".
   Fever (multiplayer): fast solves in a row (server `fever` on each XP entry and `/state` `me.fever`) warm the timer, and from the server's multiplier ×2 it glows with "🔥 Fever ×2" (×3 hotter). Boss rounds (`round.is_boss`, the middle and last round): a "Boss round" banner and the `boss` sound; the shorter time is already in `ends_at`.
   Near-miss: when a round ends unsolved (multiplayer) or on a give-up (solo), `NearMiss` slides the right tiles into place in an overlay for 1.5 s over the results.
   Coins (accounts only, separate from stars, the only thing spent; the server owns the balance, `src/api/coins.js`, `src/coins/`): earned from the daily login ("Collect" in Home's stats row, and in its coins sheet), boss rounds of ranked rooms ("+5 coins" on the XP card, `coins_earned`) and daily-streak milestones (shown on the daily result with the next one). Spent on solo lifelines (`Lifelines` under the solo controls: "First tile" locks the first answer tile into slot 1, "Remove a decoy" greys a tile out of the bank; never in the daily puzzle, rooms or challenges; they don't change stars) and on streak freezes (`BuyFreeze` on the daily result, while below the maximum). Every purchase sends the price shown; a 409 `price_changed` shows the new price and charges nothing. Guests and signed-out players see "Sign up to collect coins for lifelines". Tests mock `fetchCoins` in `src/test/setup.js`.
7. Sound (`src/sound/sound.js`, Web Audio, see `docs/SOUNDS.md`): effects for clicks, joins, the last-5-seconds ticks, round start, correct, wrong, streaks, time up, the scoreboard reveal, the podium fanfare and level up, plus a soft lobby loop and a faster round loop that crossfade. Every sound is synthesized unless `public/sounds/manifest.json` lists a file for it. Nothing plays before the first tap or key press; at most 4 effects at once; audio pauses in hidden tabs. Mute, the music and effects volumes and vibration (Android, `navigator.vibrate`; off when muted) are saved in localStorage (music defaults low).
8. Style: indigo background with light lavender cards and colourful chunky buttons (Lilita One headings, Nunito body text), bracketed title `[ REBUS PUZZLE GAME ]`, total score with a star, category line, large emojis with small rule captions. Respect reduced motion: animations are skipped for users who ask for it.

## Round data
All puzzles live on the server (Trivia-BE `PuzzleSeeder` and the admin editor). The client never has a solution, in any mode: it submits its tile order and gets a result back. There is no local rounds file.
- Single-player (`/solo`, `src/api/solo.js`): opens on the category picker (`CategoryPicker`, from `GET /api/categories`: a card per category plus Mix, under-15 "Coming soon"; Mix only if the list fails to load). `POST /api/solo {category?}` deals a game (tiles and slot counts only); `/check` (via `createSoloCheck`), `/hint` and `/give-up` per round. Signing in is optional; only accounts earn XP. The answer, explanation and fun fact arrive only with a correct check or a give-up, and are shown with `AnswerReveal`.
- Daily puzzle (`/daily`, open to everyone, `src/api/daily.js`, `DailyScreen`): 3 tries on the server, then the answer, stars, streak (🔥, best, freezes, milestone coins, Buy a freeze) and the emoji grid with Share (Web Share API, falling back to `wa.me`) and Copy (`src/daily/share.js`: "Rebus Daily #N 🧩 2/3", the grid, the streak, the link). Guests and signed-out players play without stars or streak and see a sign-up prompt. Home shows a `DailyCard`: the main card with a big Play while not done today, one line with "See result" once done; tests mock `fetchDaily` in `src/test/setup.js`.
- Challenge links (`/c/:code`, open to everyone, `src/api/challenges.js`, `ChallengeScreen`): after a room match (players only, guests too) or a solo game, "Challenge a friend" (`src/challenge/ChallengeButton.jsx`; a signed-out solo player gives a name) makes the link and offers Share and Copy ("Rebus challenge 🧩 I got 8/10. Beat me!" and the link, `src/challenge/share.js`). Friends see "Ada got 8/10. Beat that!", then play the same puzzles in order, one go each, every round on the server's clock (start, check, end; the answer comes only when the round is over), then the table of everyone who finished. Signed-out friends join with a name as a guest (the same saved guest identity as rooms). Always a friendly game. The share preview: `vercel.json` rewrites `/c/:code` to the edge function `api/challenge.js`, which serves `index.html` with the challenge's Open Graph tags, and `api/og.js` draws the share image with `@vercel/og` (fonts in `api/_fonts`, helpers and tests in `api/_lib`). Both read `VITE_API_URL` (and `VITE_SITE_URL`) at run time; neither is in the app bundle.
- Demos, examples and placeholders in the app (landing page, How to play, guide, admin form) must never use a real puzzle's answer: everything in `dist/assets` is public.

## Multiplayer screens
- Landing (`/` for signed-out visitors): hero "Guess the picture. Beat your friends." with "Play now as guest" (→ `/join`) and "Sign up", a looping hero rebus, "How it works" (Join, Race, Score, Win demos), the two game modes, a features strip (unreleased ones marked "Coming soon") and a closing call to action. Demos play only while on screen; with reduced motion they show their finished frame. Don't scale anything that shows an emoji in an animation (Chrome redraws the glyph every frame and blocks the page): slide it instead. Head tags and the share image are in `index.html` and `public/`; `VITE_SITE_URL` makes their links absolute. Keep Lighthouse performance at 90 or more: the game, room, solo, daily, challenge, leaderboard and admin screens load lazily, and pusher-js stays out of the first load.
- Every screen: a slim header (`TopBar`) with How to play, mute and settings (sound, and "Signed in as" with Log out); the landing page has mute and settings in its own nav, and Home has its own header with the same buttons.
- How to play (`<HowToPlay />`): a four-step looping walkthrough (puzzle appears, build your answer fast, speed and streaks score more, top the scoreboard) alternating a Rebus and a Sentence Builder example, with pause; static step cards with reduced motion. Shown as a dialog right after joining a room (with "Don't show again", saved in localStorage), as a "While you wait" lobby panel with Skip, and from the header anywhere. It never covers Start and closes as soon as the game starts.
- Join (`/join`, and `/?pin=CODE` for guests): Game PIN + Your name → Join, with "Log in" and "Sign up" links. A room link or QR code opened while signed out lands on `/?pin=CODE`, which shows this form with the PIN filled in. A taken name shows under the name field.
- Login and Sign up (with Google when configured). A guest's name is filled in on Sign up, and both return to the page the guest came from. A guest can still open Login, e.g. to host.
- Home (accounts and guests, `src/home/`; everything through the play buttons fits a 360x640 screen without scrolling): a header (avatar, "Hi, first name", How to play, mute, settings); for accounts one slim stats row (`StatsRow`: level and rank, coins, streak, "Collect" until today's coins are in, a thin level bar) from `user.xp` (kept fresh from in-game XP, level hidden when the server sends none) and the wallet. Level opens a sheet (stars to the next level, total, next rank, the star leaderboard link); coins open one saying what coins are for. Guests get a sign-up line instead. Then the daily card, then three buttons: "Play solo", "Host a match" (a `BottomSheet` with `HostMatchForm`: category picker, difficulty for Mix, rounds and seconds choices (counts the pool can't fill are disabled), optional room name, "I'll play too" box, a live "Ranked" or "Friendly game: doesn't count for boards" note, create room; guests get a sign-up sheet) and "Join with code" (a sheet with the code; guests go to `/join`), and a small leaderboard link at the bottom. `BottomSheet` traps focus, closes on Esc, tap outside or ✕, and returns focus to its opener.
- Lobby: game PIN, the room settings (`RoomSettingsInfo`: name, category or Mix, rounds, seconds, and the friendly label for unranked rooms), player list (max 20; guests tagged "guest"). Only the current host sees Start (disabled until a player joins) and the share link with a QR code. After a hand-over, show "you're the host now" or "X is hosting now". If the room closes, show "The host left: this room has closed".
- Race round (players): synced puzzle, server-deadline countdown, answer bar, Check.
- Host round view (watching host): the same puzzle and countdown, live "N of M solved" and scoreboard; no answer bar, no Check, no score.
- Between rounds: animated score reveal (rows slide to new ranks, scores count up). Players see their own verdict and their XP card for the round. Everyone sees "The answer was …" with the explanation and any fun fact, from `RoundEnded.answer` (or `/state` `answer` after a reload).
- Final results (podium, confetti, the player's XP card for the whole game) and leaderboard: Today, This week (default), All time (stars) and Points tabs (`/leaderboard?board=…`). The star boards have an Everyone / My state / Friends filter (`&scope=state|friends`, `&state=lagos` to browse another state); "My state" asks for the player's state once (`PATCH /api/user {state}`, the list in `src/leaderboard/states.js`, no location read) and "Set X as my state" changes it. When the player is in the list, their row is highlighted and carries the gap ("120 stars to pass Ada", "You're on top!"); only when it isn't does their own card show the rank and the gap. The points board does the same in points. A Friends board with only the player shows "Challenge a friend" (to `/solo`, which says to finish a game and send the challenge link). Friendly rooms, challenges and guests never count. Guests see "Sign up to save your score and streak" on the results. "Play Again" (new room, same settings), the friendly label on unranked results, is for any signed-in member, not guests.

## Realtime contract
Join presence channel `room.{code}`. Events: `PlayerJoined`, `PlayerLeft`, `MatchStarted`, `RoundStarted` (puzzle + server deadline), `AnswerResult`, `ScoreboardUpdated`, `RoundEnded` (with `answer` and the round's `xp` list), `MatchEnded` (with the game's `xp` list), and in the lobby `HostChanged` (`host_id`, `host_name`, `previous_host_id`, `reason`: `left` or `disconnected`) and `RoomClosed` (`reason: host_left`). Payloads with players include `is_guest`. On reconnect, call the state sync endpoint (`GET /api/rooms/{code}/state`) and rebuild the UI from it.
Players re-join first (`POST /api/rooms/{code}/join`, idempotent), then fetch state. Account holders read `/state` first to learn whether they host. The host, playing or not, never calls `/join` (the server answers 422 for the host), including after a hand-over: it only reads `/state`, whose `me.is_host` / `me.is_player` say which view to show. A watching host also never calls `/answer` (403); in the lobby any host may call `/leave`. The host may subscribe to the presence channel; its member info has `is_host: true`.

## Decisions already made
From `../FEATURES-PLAN.md` (updated 2026-12-23). Where answers, scores and puzzles live: `../Trivia-BE/AUDIT.md`.
1. **Stars = the existing XP**, shown to players as "stars". Code keeps `xp_events` and `users.xp_total`. No new star tables. Match points stay as the score inside one match. Stars only go up and drive rank titles and boards. **Coins** (step 9) are separate and are the only thing spent.
2. **Server owns the truth** for answers, XP, coins and streaks.
3. **Guests** can play with no sign-up but never reach boards. Existing guest merge stays.
4. **Nigeria time** (Africa/Lagos) for daily puzzle and weekly boards, already in `config/game.php`.
5. **One concept: category.** Naija packs are new categories. A category needs 15+ playable puzzles, otherwise "coming soon".
6. **Ranked vs custom.** A room with default rounds and seconds is ranked and feeds boards. Changing rounds or seconds makes it custom: no boards, small capped daily XP. Choosing only a category stays ranked.
7. **Solo XP anti-farming.** XP only for the first correct solve of each puzzle per player, and only a few wrong checks per puzzle before it pays 0. Signed-out players earn nothing.
8. **Content is the bottleneck.** Claude drafts, you check every puzzle and explanation (Naija and Pidgin ones need a native check).
9. **Low-end phones:** light CSS animation, tiny audio files, visible mute. Haptics are Android only.

## Rules for Claude Code
- Plan first, then build. Keep components small and tested.
- Never trust the client for score or correctness.
- Never trust the client for roles either: hide host controls from everyone but the current host, but the server enforces who may create, start, join and answer.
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
