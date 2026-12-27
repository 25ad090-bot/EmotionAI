# 🔷 EmotionAI — Intelligent Emotion Visualization & Wellbeing Platform

A real-time emotion analytics mini project inspired by modern emotion-AI dashboards (face detection, sentiment analysis, speech emotion and emotion analytics). It combines three ways to detect emotion — **face (webcam)**, **text**, and **voice** — into one dashboard with charts, an emotion wheel, and a complete detection log.

## Features

- **🎥 Live Face Emotion Detection** — webcam video with a face-tracking box and live probability bars (Neutral / Happy / Sad / Angry / Fear / Surprise / Disgust) using the `face-api.js` TinyFaceDetector + landmark + expression models. If the camera or model is unavailable, a clearly labeled simulation mode runs instead.
- **🔐 Login / Sign-up / Sign-out** — first visit opens a login gate (with a one-click demo account and a “Continue as guest” option). Accounts and the session are stored only in this browser (`localStorage`, demo-only — not secure), the logged-in name/avatar appear in the sidebar and sync to the “Hi, …!” greeting and check-in form. Forgot-password reset is included, every user gets separate private records (per-user storage keys), and Sign out returns to the login screen. See `EMOTIONAI-UPGRADE-PLAN.md` for the phase plan and `SUPABASE-SCHEMA.sql` for the production database design (the app currently runs on the localStorage adapter with the same field shape).
- **🌸 Daily Mood Check-in** (restored from the previous project) — name + personalized greeting, mood chips or custom mood, intensity slider (1–5), optional journal note, Support & Boost (joke/quote/music with regenerate), a guided breathing exercise, and Good/Better/Worst feedback after the boost. Includes a weekly-goal tracker (5 check-ins), header streak pill, this-week mini bars, and one-time migration of check-ins saved by the old project in this browser.
- **✨ Text Sentiment Analysis** — type any sentence to get Positive/Negative/Neutral, polarity (−1…+1) with a slider meter, detected emotion, subjectivity, confidence, and per-word token highlighting (green = positive, red = negative). Includes sample sentences and a recent-predictions list.
- **🎙️ Voice Emotion (trained model)** — live microphone waveform, volume meter and pitch readout, plus a **pretrained wav2vec2 speech-emotion model** (ONNX via Transformers.js) that classifies the recorded audio every few seconds (heuristic label only while loading/fallback). Includes recording playback and save-to-log.
- **📈 Analytics dashboard**
  - KPI cards: face scans (24h), total detections, trending emotion, positive share
  - Emotion distribution doughnut chart
  - Emotion confidence timeline (line chart over recent detections)
  - Emotion wheel — valence × arousal scatter of all detections
  - 28-day mood calendar (emoji per day, hover for detail)
  - Detection log table (time, source, emotion, confidence, valence, arousal, detail) with search and CSV export — all saved in `localStorage`

## How to run

No build step or backend needed:

```bash
python -m http.server 8765
```

Then open http://localhost:8765/ in a browser.

- An internet connection is needed for the Chart.js, face-api.js and model CDNs.
- Camera/microphone need browser permission; on `localhost` this works in Chrome/Edge.
- Sample detections are seeded on first run so the charts are alive immediately — use **Clear history** in the Analytics section to start empty.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | Page layout: navbar, KPI row, live face card, probability panel, text analyzer, voice card, analytics, log |
| `style.css` | Clean EmotionAI design system — dark navy/violet by default, light theme toggle, responsive app shell |
| `script.js` | Face detection + demo fallback, lexicon sentiment analyzer, microphone waveform + pretrained wav2vec2 voice-emotion model (heuristic fallback), charts, emotion wheel, `localStorage` log |

## Credits & honest notes

- Face detection model: [face-api.js](https://github.com/justadudewhohacks/face-api.js) (TinyFaceDetector + FaceLandmark68 + FaceExpressionNet), loaded from CDN.
- Charts: [Chart.js](https://www.chartjs.org/).
- The text analyzer is a rule-based lexicon demo (not a trained NLP model) voice uses a pretrained wav2vec2 speech-emotion ONNX model via Transformers.js (with a volume/pitch heuristic only while it loads) — both are labeled as such in the UI.
- All detection data is stored only in your browser (`localStorage`).
