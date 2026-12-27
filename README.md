# 🔷 Emotion Visualization Dashboard

**EmotionAI — Intelligent Emotion Visualization & Wellbeing Platform**

A real-time emotion analytics mini project inspired by modern emotion-AI dashboards (face detection, sentiment analysis, speech emotion and emotion analytics). It combines four ways to detect emotion — **face (webcam)**, **text**, **voice**, and **manual check-in** — into one dashboard with charts, an emotion wheel, journaling, AI insights, and a complete detection log.

**🌐 Live website:** https://25ad090-bot.github.io/EmotionAI/ · **Repo:** https://github.com/25ad090-bot/EmotionAI

## Features

- **🎥 Live Face Emotion Detection** — webcam video with a face-tracking box and live probability bars (Neutral / Happy / Sad / Angry / Fear / Surprise / Disgust) using the `face-api.js` TinyFaceDetector + landmark + expression models. If the camera or model is unavailable, a clearly labeled simulation mode runs instead.
- **🔐 Login / Sign-up / Sign-out + 🗄️ Real Database** — first visit opens a login gate (one-click demo account + “Continue as guest”). When served by the Node server (`npm start`), accounts live in a real **SQLite database** (`data/emotionai.db`): scrypt-hashed passwords, 7-day sessions, and per-user synced emotion entries, journal, gratitude, chat, activities, and preferences via `/api/me` + `/api/sync` — data persists across restarts and devices using that server. On static hosting (GitHub Pages) the same UI falls back to per-browser `localStorage` demo mode. The logged-in name/avatar appear in the sidebar/topbar and sync to the “Hi, …!” greeting and check-in form; forgot-password reset is included. See `DEPLOY.md` for database details and `SUPABASE-SCHEMA.sql` for the production PostgreSQL design (identical field shape).
- **🌸 Daily Mood Check-in** (restored from the previous project) — name + personalized greeting, mood chips or custom mood, intensity slider (1–5), optional journal note, Support & Boost (joke/quote/music with regenerate), a guided breathing exercise, and Good/Better/Worst feedback after the boost. Includes a weekly-goal tracker (5 check-ins), header streak pill, this-week mini bars, and one-time migration of check-ins saved by the old project in this browser.
- **✨ Text Sentiment Analysis** — type any sentence to get Positive/Negative/Neutral, polarity (−1…+1) with a slider meter, detected emotion, subjectivity, confidence, and per-word token highlighting (green = positive, red = negative). Includes sample sentences and a recent-predictions list.
- **🎙️ Voice Emotion (trained model)** — live microphone waveform, volume meter and pitch readout, plus a **pretrained wav2vec2 speech-emotion model** (ONNX via Transformers.js) that classifies the recorded audio every few seconds (heuristic label only while loading/fallback). Includes recording playback and save-to-log.
- **📈 Analytics dashboard**
  - KPI cards: total entries, today's mood, positive mood %, most common emotion (all computed from records)
  - Emotion distribution doughnut chart + weekly mood trend
  - Emotion confidence timeline (line chart over recent detections)
  - Emotion wheel — valence × arousal scatter of all detections
  - 8-week heatmap, trigger analysis, daily timeline, and 28-day mood calendar
  - Detection log table (time, source, emotion, confidence, valence, arousal, detail) with search, filters, per-record delete, and CSV/JSON export
- **📖 App pages (15-view sidebar):** Mood Journal (CRUD + search/filter), monthly Emotion Calendar with day details, AI Emotion Insights (evidence-based, with forecast uncertainty), AI Mood Assistant chat, Smart Recommendations, Wellness Center (affirmations, gratitude, reflection, goals), Relaxation Studio (breathing, meditation/focus timers, generated rain/ocean/nature sounds, Calm Mode), Achievements computed from real activity, Reports & Export (monthly story, printable PDF, CSV/JSON), Notifications center, and Profile & Settings (themes, permissions, privacy, data deletion)

## How to run

**Live website (no setup):** https://25ad090-bot.github.io/EmotionAI/ — use the demo account button or guest mode.

**With the real database (Node server, recommended):**

```bash
npm start            # serves the app + SQLite API on PORT (default 8080)
# or: PORT=3000 npm start
```

Then open http://localhost:3000/ (or your `PORT`) in a browser. The database
file `data/emotionai.db` is created automatically; back it up by copying it.

**Static-only alternative (local demo mode, no database):**

```bash
python -m http.server 8765
```

**Docker:** `docker build -t emotionai . && docker run -p 8080:8080 emotionai`

See `DEPLOY.md` for VPS/Docker/Render/Railway instructions.

- An internet connection is needed for the Chart.js, face-api.js and model CDNs.
- Camera/microphone need browser permission and a secure context (`localhost` or HTTPS works in Chrome/Edge).
- In local demo mode, sample detections are seeded on first run so charts are alive immediately — use **Clear history** in Analytics to start empty. On the Node server, register an account for private, persistent records.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | 15-page app shell: sidebar/topbar, dashboard, check-in (face/text/voice/manual), results, journal, analytics, calendar, insights, assistant, wellness, relaxation, achievements, reports, notifications, settings |
| `style.css` | Clean app design system — dark navy/violet by default, light theme toggle, responsive app shell |
| `script.js` | Face detection + demo fallback, lexicon sentiment analyzer, microphone + pretrained wav2vec2 voice model (heuristic fallback), charts, emotion wheel, database sync layer with `localStorage` fallback |
| `server.js` | Zero-dependency Node server: static hosting + SQLite database API (`/api/*`, `/healthz`) using built-in `node:sqlite` |
| `package.json` / `Dockerfile` / `DEPLOY.md` | Run/deploy configuration (npm start, Docker image, VPS/Render/Railway guide) |
| `SUPABASE-SCHEMA.sql` | Production PostgreSQL/Supabase schema (10 tables, indexes, Row-Level Security) |
| `dataset/` | Demo dataset: 397 unified emotion records (CSV/JSON) + 112 labeled texts + reproducible generator |
| `PROJECT-REPORT.*` / `LITERATURE-SURVEY*.md/pdf` | Project report and literature surveys (prose + tabular) |
| `data/emotionai.db` | Runtime SQLite database (created automatically, gitignored) |

## Credits & honest notes

- Face detection model: [face-api.js](https://github.com/justadudewhohacks/face-api.js) (TinyFaceDetector + FaceLandmark68 + FaceExpressionNet), loaded from CDN.
- Charts: [Chart.js](https://www.chartjs.org/).
- The text analyzer is a rule-based lexicon demo (not a trained NLP model); voice uses a pretrained wav2vec2 speech-emotion ONNX model via Transformers.js (with a volume/pitch heuristic only while it loads) — both are labeled as such in the UI.
- Data storage: on the Node server, accounts/records live in the SQLite database (`data/emotionai.db`) and sync per user; on GitHub Pages/static hosting they remain in each browser's `localStorage` (demo mode). Never reuse a real password with the demo-grade auth.
