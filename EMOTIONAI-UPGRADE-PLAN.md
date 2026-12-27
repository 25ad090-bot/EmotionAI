# EMOTIONAI — Phase 1 Inspection Report & Upgrade Plan

## Existing architecture (verified by inspection)

- **Type:** Static single-page frontend only. No `package.json`, no backend, no database server.
  - `index.html` (~470 lines after auth/check-in additions), `script.js` (~1,100 lines), `style.css` (~650 lines)
  - Served locally by `python -m http.server 8765`
- **External dependencies (CDN):** Chart.js 4.4, face-api.js 0.22.2 + TinyFaceDetector/FaceLandmark68/FaceExpressionNet models (GitHub Pages CDN), Google Fonts (Inter).
- **Database:** Browser `localStorage` only:
  - `emoVisionDetectionsV1` — unified detection records (source, emotion, confidence, 7-emotion scores, detail, timestamp)
  - `emoVisionStatsV1` — face scan counter
  - `emoVisionUsersV1` / `emoVisionSessionV1` — demo auth accounts + session (hashed demo passwords)
  - `emoVisionUserName`, `emoVisionMigratedV1` — check-in identity + legacy migration flag
  - `moodCompanionData` — legacy key from the removed Mood Companion project (migrated once)
  - `sessionStorage: emoVisionGuest` — guest browsing flag
- **Working features:** live face detection (real model + labeled simulation fallback), lexicon text sentiment with token highlighting, microphone waveform + pitch heuristic, daily manual check-in (name, mood chips/custom, intensity, journal note), Support & Boost (jokes/quotes/music), guided breathing, Good/Better/Worst feedback, weekly goal, streak, 28-day calendar, distribution + timeline charts, valence×arousal wheel, detection log with search, CSV export, demo auth (login/sign-up/sign-out/guest/demo account).

## Problems identified

1. Single scrolling page with anchor links — no real multi-page navigation or information architecture.
2. Records lack `userId`, `trigger`, and `correctedEmotion` fields (Phase 5 data model incomplete).
3. No Mood Journal (CRUD), monthly calendar page, insights engine, AI assistant, wellness center, achievements, reports/PDF, notification center, or settings pages.
4. Analytics are tied to one scroll position; dashboard lacks recent-history, weekly-insight and recommendation widgets.
5. No theme toggle (cream light only), no toast system, charts rebuild fully on each record, face scan counter increments even without a detected face.
6. Seeded sample detections are mixed with real ones (labeled by source `sample`/`text` seed details) — kept for demo, clearable via Clear history.
7. Demo auth is local-only (documented in UI) — acceptable for a mini project, not production security.

## Upgrade plan (implemented phase-by-phase, app stays runnable)

- **Phase 2 — Navigation shell:** collapsible sidebar with the 15 required pages in order; existing modules become views (Dashboard / Emotion Check-in / Emotion Analytics); mobile drawer.
- **Phase 3 — Dashboard:** greeting, live date/time, quick check-in entry, real-record KPIs (total, today's mood, weekly positive %, most frequent), distribution + weekly-trend charts, recent history, computed weekly insight + recommended activity.
- **Phase 4/5 — Detection + unified data:** keep face/text/voice/manual detectors; add `userId`, `trigger`, `correctedEmotion` to every record; correction UI on the Results page; estimates-not-diagnosis disclaimers retained.
- **Phase 6 — Journal & Calendar pages:** journal CRUD (localStorage) with search/filter; monthly calendar with day-detail view.
- **Phase 7 — Analytics:** existing distribution/timeline/wheel/28-day heatmap retained; date-range-safe (all computed from records), CSV/JSON export.
- **Phase 8 — AI Insights engine:** insights computed from records only (frequency, trends, week comparison, consistency, triggers, pattern change, reflection prompts), each with evidence + range.
- **Phase 9 — AI Mood Assistant:** rule-based supportive chat using the user's own records (no diagnosis language).
- **Phase 10 — Wellness:** breathing (existing), meditation timer, gratitude journal, daily affirmation, Calm Mode, goals/streaks (existing), achievements computed from records, monthly emotion story (in Reports), forecast with uncertainty (Insights, based on weekday averages).
- **Phase 11 — Reports & Settings:** monthly printable PDF report (browser print), CSV/JSON export, profile editing, notification preferences, dark/light themes, per-record and full-data deletion.
- **Phase 12 — UI system:** dark navy/violet default with light theme toggle, skeleton/empty/error states, toasts, focus-visible styles, responsive layouts.
- **Phase 13 — Testing:** browser verification of navigation, CRUD, detection, charts, assistant, themes, exports, and console cleanliness after each phase.

No existing files are deleted; new pages and shared data fields are added around the working modules.
