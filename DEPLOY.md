# Deploying Emotion Visualization Dashboard

Emotion Visualization Dashboard is a static web app (HTML/CSS/JS) with a zero-dependency Node server
(`server.js`) for self-hosting. When served by the Node server, the app uses a
**real SQLite database** (`data/emotionai.db`, created automatically via Node's
built-in `node:sqlite`): server-side accounts (scrypt-hashed passwords),
7-day sessions, and synced emotion entries, journal, gratitude, chat,
activities, and settings — data persists across restarts and devices that use
this server. On static hosting (GitHub Pages) there is no API, so the app
transparently falls back to per-browser `localStorage` demo mode. A production
PostgreSQL/Supabase design with the same field shape is in `SUPABASE-SCHEMA.sql`.

## Option A — Already live (GitHub Pages)

**https://25ad090-bot.github.io/EmotionAI/**

Every push to `main` on https://github.com/25ad090-bot/EmotionAI redeploys
automatically in ~1 minute. This is the fastest way to share a working link.

## Option B — Any Node.js server / VPS (recommended for "run on a server")

Requirements: Node.js ≥ 18.

```bash
git clone https://github.com/25ad090-bot/EmotionAI.git
cd EmotionAI
PORT=8080 npm start
```

Then open `http://<your-server-ip>:8080/` and check `http://<your-server-ip>:8080/healthz`.

Keep it running with PM2 (optional):

```bash
npm install -g pm2
PORT=8080 pm2 start server.js --name emotionai
pm2 save && pm2 startup
```

Or with systemd (optional):

```ini
# /etc/systemd/system/emotionai.service
[Unit]
Description=EmotionAI server
After=network.target

[Service]
WorkingDirectory=/path/to/EmotionAI
Environment=PORT=8080
ExecStart=/usr/bin/node server.js
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

## Option C — Docker (works on any cloud VM)

```bash
docker build -t emotionai .
docker run -d --name emotionai -p 8080:8080 --restart unless-stopped emotionai
```

## Option D — Render / Railway / Fly.io (free tiers)

1. Push this repo to GitHub (already done: `25ad090-bot/EmotionAI`).
2. Create a new **Web Service** from the repo.
3. Build command: *(none needed)* · Start command: `npm start`
4. The platform injects `PORT` automatically; the server binds `0.0.0.0:$PORT`.

## Google sign-in (Continue with Google)

Uses Google Identity Services + server-side token verification
(`POST /api/google`). Any Google account can sign in once configured:

1. Google Cloud Console → **APIs & Services → Credentials → Create credentials →
   OAuth client ID** (Application type: **Web application**).
2. Under **Authorized JavaScript origins** add your origins, e.g.
   `http://localhost:3000` and `https://25ad090-bot.github.io`.

   If Google shows “Access blocked: no registered origin (Error 401:
   invalid_client)”, that exact origin is missing for this Client ID — add it,
   Save, wait a few minutes for propagation, hard-refresh (Ctrl+F5), and try again.
3. On the login page, tap **Continue with Google** → paste the Client ID into
   the one-time setup box → **Save** (stored in that browser and sent with the
   credential; the server verifies the token audience matches it). For a shared
   deployment, also set the server env `GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`
   (it takes precedence when present).
4. Restart the server (`npm start`) and redeploy the frontend.

Until a Client ID is configured, the button explains the setup and the
email/demo/guest flows keep working. Google users are stored like normal
accounts (name/email from Google, sessions synced as usual); on static
hosting without the Node API, Google sign-in needs the server at `POST /api/google`.

Until a Client ID is configured, the login page also offers a clearly labeled
**demo** Google continue (any Gmail address, unverified, local-only) so the flow
can be demonstrated; verified Google login activates automatically once the ID
is saved in the setup box.

The button goes straight to Google's OAuth **popup account chooser**
(`initTokenClient`, scope `openid email profile`); the server verifies the
access token via Google `tokeninfo` + `userinfo` (`POST /api/google-access`)
and checks the audience matches the configured Client ID. Popups must be
allowed for the site, and the origins in step 2 must be authorized.

> **Blank white tab at `accounts.google.com/gsi/transform`?** That page is
> Google's One-Tap/button iframe helper. It stays blank when FedCM or
> third-party cookies are blocked (common in Brave and some Chrome setups),
> and its callback may never fire. EmotionAI therefore does **not** use the
> rendered GIS button or `prompt()` at all — the custom button opens the
> OAuth popup directly. If a popup still hangs blank for 15s, the login page
> shows an escape message with an **“Open Google sign-in in this tab
> instead”** link: a full-page redirect to Google's chooser
> (`response_type=token`) that returns to this site with `#access_token=…`.
> That link needs this site's exact URL (e.g. `http://localhost:3000/` or
> `https://25ad090-bot.github.io/EmotionAI/`) under **Authorized redirect
> URIs** for the Client ID — a `redirect_uri_mismatch` error page from
> Google means that entry is missing; add it exactly, Save, wait a few
> minutes, and retry. Closing any already-open blank Google tab is safe.

## Database

- File: `data/emotionai.db` (SQLite, WAL mode). Override with `DB_PATH=/path/to/db.sqlite`.
- Back up by copying that single file. It is gitignored — never commit it.
- Face/voice session reports are also written as Markdown files under
  `reports/<user-email>/face/` and `reports/<user-email>/voice/` on the server
  (override with `REPORTS_DIR`). They are listed/downloadable on the Reports page
  and indexed in the `reports` table. This folder is gitignored too.
- Docker: persist it with a volume: `docker run -v emotionai-data:/app/data -p 8080:8080 emotionai`.
- Tables: `users`, `sessions`, `emotion_entries`, `mood_journals`,
  `gratitude_entries`, `user_state` (chat/activities/preferences/stats).
- API (Bearer token from `/api/login`, `/api/register`, or `/api/demo`):
  `GET /api/me` (pull all my data), `PUT /api/sync` (replace my synced data),
  `PUT /api/profile`, `POST /api/reset`, `POST /api/logout`, `DELETE /api/account`.
- Auth is demo-grade (local accounts, no email verification). For production
  multi-user accounts use Supabase Auth + the schema in `SUPABASE-SCHEMA.sql`.

## Important notes

- **Camera/microphone:** browsers require a secure context. `localhost` and any
  HTTPS URL (GitHub Pages, Render, your domain behind a reverse proxy) work;
  plain-HTTP public IPs will block `getUserMedia`. Put the server behind HTTPS
  (e.g. Caddy/Traefik/Let's Encrypt) for a public IP/hostname.
- **First load needs internet** for CDN libraries/models (Chart.js, face-api.js,
  the wav2vec2 voice model via Transformers.js).
- **Accounts are demo-grade:** on the Node server they live in SQLite with
  scrypt-hashed passwords and 7-day session tokens; on GitHub Pages (no API)
  they fall back to per-browser `localStorage`. For production multi-user
  accounts, migrate to Supabase Auth using `SUPABASE-SCHEMA.sql`.
- **Health check:** `GET /healthz` returns `{"status":"ok",...}` — point your
  platform's health check there.
