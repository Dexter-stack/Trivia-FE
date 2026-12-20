# Deploying the frontend to Vercel

## Before you start

- The API (`api.<domain>`) and Reverb (`ws.<domain>`) are live over HTTPS, and Nginx passes WebSocket upgrades through to Reverb.
- You have Reverb's `REVERB_APP_KEY` from the backend's `.env`. Only the **key** goes to the frontend, never `REVERB_APP_SECRET`.
- Tests pass locally: `npm test && npm run build`.

## Environment variables

`VITE_*` values are compiled into the JavaScript bundle at build time. That means:
- Anyone can read them in the browser, so put nothing secret in them.
- After changing one, you must **redeploy** for it to take effect.

| Name | Production value | Notes |
|---|---|---|
| `VITE_API_URL` | `https://api.<domain>` | No trailing slash and no `/api`. The app adds `/api/...` itself. |
| `VITE_REVERB_APP_KEY` | the backend's `REVERB_APP_KEY` | Public by design. The older name `VITE_REVERB_KEY` also works. |
| `VITE_REVERB_HOST` | `ws.<domain>` | Host only: no `wss://` and no port. |
| `VITE_REVERB_PORT` | `443` | The public port Nginx listens on, not Reverb's internal 8080. |
| `VITE_REVERB_SCHEME` | `https` | Makes the client use `wss://`. |
| `VITE_GOOGLE_CLIENT_ID` | your Google OAuth web client id | Optional. Must be the same id as the backend's `GOOGLE_CLIENT_ID`. Left empty, the Google button is hidden (the backend answers 503 without its own id). In Google Cloud Console, add the Vercel site (and `http://localhost:5173` for dev) to the client's **Authorized JavaScript origins**. |
| `VITE_SITE_URL` | `https://play.<domain>` (or your Vercel URL) | Optional. The site's public address, no trailing slash. Used for the landing page's canonical link and the absolute share-image URL in its Open Graph tags (`public/og-image.png`). Left empty, those two tags are left out and the image URL stays relative, which some link previews ignore. |

For local development, copy `.env.example` to `.env.local`. It points at `http://localhost:8000` and Reverb on `localhost:8080` over `http`.

## Steps

1. **Push the repo to GitHub.** `.gitignore` already excludes `.env*` except `.env.example`.
2. **Import it in Vercel:** New Project → pick the repo.
   - Framework preset: **Vite** (detected automatically)
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
   - Node.js version (Settings → Build & Development Settings): **24.x**. `package.json` requires Node 22.22 or newer.
3. **Add the variables above** under Settings → Environment Variables, for **Production**.
   - If you also want preview deployments to work against the live API, add the same values for **Preview**, and see the CORS note below.
4. **Deploy.** `vercel.json` sends every path to `index.html`, so links like `/room/ABC234` and page refreshes work.
5. **Custom domain** (optional): Settings → Domains → add `play.<domain>` or the root domain, and create the DNS record Vercel shows you.

## Backend settings that must match the frontend's URL

On the server, in the Laravel `.env`, then run `php artisan config:cache`:

- **CORS and socket origins:** both come from the backend `.env`. Set `CORS_ALLOWED_ORIGINS` to your Vercel production URL and custom domain (comma-separated, e.g. `https://rebus.vercel.app,https://play.<domain>`). To let preview deployments in, set `CORS_ALLOWED_ORIGIN_PATTERNS` to a pattern such as `#^https://rebus-[a-z0-9-]+\.vercel\.app$#`. Locally it allows only `http://localhost:5173`, so run the Vite dev server on that port or change the variable.
- **Reverb:** `REVERB_SERVER_HOST=0.0.0.0` and `REVERB_SERVER_PORT=8080` (Nginx proxies `wss://ws.<domain>` to it). Set `REVERB_HOST=ws.<domain>`, `REVERB_PORT=443`, `REVERB_SCHEME=https` so Laravel publishes events to the public address.
- **Workers:** Supervisor runs `php artisan reverb:start` and a queue worker for the `default` and `broadcasts` queues. Without the `broadcasts` worker no events are sent. Without the `default` worker, round timers never fire.

## Smoke test after deploying

Use two browsers, or one normal window and one private window, logged in as two different users.

1. Open the site and log in. A refresh keeps you signed in.
2. Browser A creates a room. Browser B joins with the code, and A's lobby shows B straight away (this confirms WebSockets and channel auth work).
3. In DevTools → Network → WS, there is a connection to `wss://ws.<domain>/app/<key>` and **no** errors from `/api/broadcasting/auth`.
4. A starts the match. Both browsers show the same puzzle and their countdowns agree to within a second.
5. Solve it in A. B sees "1 player has solved it", and A's score goes up by 60 plus the speed bonus.
6. When time runs out, both see "Round 1 is over" and the "Next round in 5s" countdown, then round 2.
7. Turn B's network off for about 10 seconds and back on (DevTools → Network → Offline). The banner shows "Connection lost", then disappears, and B is back on the current round.
8. Let the match finish. Both see the same winner and the same leaderboard.

## When something goes wrong

| What you see | Likely cause |
|---|---|
| Login says "VITE_API_URL is not set." | The variable is missing, or you didn't redeploy after adding it. |
| Login fails, and the console shows a CORS error | The backend's `CORS_ALLOWED_ORIGINS` doesn't include this site's URL. |
| "Live updates are not set up on this site." | `VITE_REVERB_APP_KEY` or `VITE_REVERB_HOST` is missing. |
| "Connecting to live updates…" never goes away | Wrong `VITE_REVERB_HOST`, port or scheme, Nginx isn't upgrading WebSockets, or Reverb isn't running. |
| "Could not join the live room." | `/api/broadcasting/auth` failed. Check the token, CORS, and that the user is in the room. |
| The lobby never updates, but no errors appear | The `broadcasts` queue worker isn't running. |
| Rounds never advance after "Time's up" | The `default` queue worker isn't running, so the round timer jobs never execute. |
| Refreshing `/room/ABC234` gives a 404 | `vercel.json` is missing from the deployment. |
