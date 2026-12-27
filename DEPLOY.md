# Deploying EmotionAI

EmotionAI is a static web app (HTML/CSS/JS) with a zero-dependency Node server
(`server.js`) for self-hosting. User data (accounts, detections, journal) is
stored in each visitor's browser `localStorage` — there is no database to run.
A production PostgreSQL/Supabase design is in `SUPABASE-SCHEMA.sql`.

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

## Important notes

- **Camera/microphone:** browsers require a secure context. `localhost` and any
  HTTPS URL (GitHub Pages, Render, your domain behind a reverse proxy) work;
  plain-HTTP public IPs will block `getUserMedia`. Put the server behind HTTPS
  (e.g. Caddy/Traefik/Let's Encrypt) for a public IP/hostname.
- **First load needs internet** for CDN libraries/models (Chart.js, face-api.js,
  the wav2vec2 voice model via Transformers.js).
- **Accounts are demo-grade:** sign-up/login data lives in each browser's
  `localStorage`. For real multi-device accounts, migrate the data layer to the
  Supabase schema in `SUPABASE-SCHEMA.sql` (identical field shape).
- **Health check:** `GET /healthz` returns `{"status":"ok",...}` — point your
  platform's health check there.
