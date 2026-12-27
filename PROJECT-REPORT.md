# EMOTIONAI — Intelligent Emotion Visualization & Wellbeing Platform

## Project Report (Mini Project)

| Field | Detail |
|---|---|
| Project Title | EmotionAI – Intelligent Emotion Visualization & Wellbeing Platform |
| Student Name | _[Your Name]_ |
| Register / Roll No. | _[Your Register Number]_ |
| Class / Branch | _[Class & Branch]_ |
| Guide / Faculty | _[Guide Name]_ |
| Institution | _[College Name]_ |
| Submitted To | _[Department / University]_ |
| Academic Year | 2025–26 |

---

## 1. Abstract

EmotionAI is a browser-based application that helps users detect, record, track, and visualize their emotions through four complementary methods: **facial emotion detection (webcam)**, **text sentiment analysis**, **voice tone estimation (microphone)**, and **manual mood check-in**. Every result — regardless of method — is saved into one unified, per-user data store and immediately reflected across the dashboard, analytics charts, calendar, journal, insights, and reports. On top of this record system, the platform provides an AI-style insights engine (computed strictly from the user's own history), a supportive mood assistant chatbot, smart activity recommendations, a wellness center (breathing, meditation timer, gratitude journal, affirmations, Calm Mode), achievements, notifications, and downloadable reports. The application is implemented as a responsive vanilla web app (HTML/CSS/JavaScript, Chart.js, face-api.js) with all data stored locally in the browser; a normalized PostgreSQL/Supabase schema (`SUPABASE-SCHEMA.sql`) is included as the production database design following the same data model.

**Keywords:** emotion recognition, sentiment analysis, mood tracking, wellbeing, data visualization, face-api.js, Chart.js.

---

## 2. Introduction

### 2.1 Background
Emotional self-awareness — noticing and understanding one's feelings over time — is linked to healthier coping and study/work performance. Digital tools (mood diaries, meditation apps, sentiment dashboards) already exist, and modern browsers now expose powerful free capabilities: webcam/microphone access (`getUserMedia`), audio analysis (Web Audio API), and on-device face-expression models. Combining these into one coherent, privacy-friendly dashboard makes emotion tracking practical without sending personal data to a server.

### 2.2 Problem Statement
Existing single-purpose tools (a mood diary here, a sentiment demo there) fragment a user's emotional history. A student needs one place to (a) record how they feel through whatever channel is natural in the moment — typing, speaking, showing their face, or tapping a mood — (b) see patterns over days and weeks, and (c) receive gentle, evidence-based suggestions. EmotionAI unifies these into a single application with one consistent record system.

### 2.3 Objectives
1. Detect emotion estimates from face, text, voice, and manual input.
2. Store every result in one unified, per-user record system.
3. Visualize patterns: distribution, trends, heatmaps, calendars, triggers, and timelines.
4. Generate insights and recommendations **from the user's actual records** (no invented statistics).
5. Support wellbeing habits: breathing, meditation, gratitude, affirmations, calm mode, goals, and streaks.
6. Provide authentication, journaling, notifications, reports/exports, and privacy controls in a polished, responsive SaaS-style interface.

### 2.4 Scope and Limitations (honest boundaries)
- The face module uses a real pretrained model (face-api.js). Text analysis is a transparent **lexicon-based** scoring method, and voice uses a **pretrained wav2vec2 speech-emotion model** (ONNX via Transformers.js, with the volume/pitch heuristic only as a loading fallback) — text remains a transparent lexicon demo, labeled in the UI; none of these are clinical models.
- AI outputs are explicitly presented as **estimates for reflection, not psychological diagnoses**.
- The current build stores data in browser `localStorage` (per-user keys). The included `SUPABASE-SCHEMA.sql` defines the production PostgreSQL/Supabase design (tables, indexes, Row-Level Security) with the identical field shape for migration.
- Emotion estimates from face/voice are approximate: lighting, camera angle, accent, and room noise affect results (stated in the UI and this report).

---

## 3. Reference Study

The design and feature set were informed by studying 16 existing emotion-detection products and research dashboards, including:

- **Real-time webcam emotion dashboards** (camera panel + live emotion probability bars + scan statistics) — inspired the Live Face module and KPI row.
- **Text sentiment analyzers** (input box, sentiment label with confidence, recent predictions; polarity/subjectivity scores; token-level highlighting) — inspired the Text module.
- **Speech emotion research UIs** (waveform/spectrogram colored by detected emotion, micro-segment logs with confidence/arousal/valence, segment timelines) — inspired the Voice module, detection log, and valence–arousal wheel.
- **Bimodal (audio + text) emotion systems** with per-modality probability charts — inspired the idea of one record format receiving scores from any modality.
- **Commercial wellbeing dashboards** (circumflex emotion models — valence × arousal quadrants, weekly summaries, insight panels, calendar heatmaps) — inspired the emotion wheel, heatmap, and insights pages.
- **Premium dark SaaS dashboards** (sidebar navigation, KPI cards, donut/line charts, achievement badges) — informed the overall visual design.

No reference code or assets were copied; all implementation is original for this project (libraries used are credited in Section 12).

---

## 4. Requirements Analysis

### 4.1 Functional requirements
1. **Authentication:** register, login, logout, forgot-password reset, demo account, guest mode, protected first-visit gate, per-user private records.
2. **Dashboard:** personalized greeting, live date/time, KPIs (total entries, today's mood, positive %, most frequent emotion — all computed from records), weekly trend + distribution charts, recent history, computed insight, recommended activity, quick check-in entry.
3. **Emotion check-in (4 methods):** text sentiment with confidence and token highlights; webcam face detection with bounding box and live probabilities, permission/error handling; microphone waveform with pretrained wav2vec2 voice-emotion classification of the recorded audio (heuristic fallback), volume/pitch readouts, and recording playback; manual selection of 7 emotions with intensity, notes, and triggers. Users can correct any AI prediction.
4. **Unified records:** one store with user, emotion, method, confidence, scores, detail, timestamp, trigger, corrected emotion.
5. **Results page:** latest detection with breakdown, correction buttons, suggested activity.
6. **Mood journal:** create/edit/delete/search/filter entries with mood, notes, date-time.
7. **Analytics:** distribution doughnut, timeline line chart, valence–arousal wheel, 28-day calendar strip, 8-week heatmap, trigger analysis, daily timeline (morning/afternoon/evening/night), date-range (7D/30D/3M/Custom) + emotion/method filters, CSV/JSON export.
8. **Calendar:** monthly view, prev/next navigation, day detail (detections + journal).
9. **AI insights:** most frequent emotion, positive trend, week comparison, consistency, top triggers, pattern shift, weekday forecast with uncertainty, reflection suggestions — each with evidence and date range.
10. **AI assistant:** supportive chatbot with quick prompts (stressed/sad/motivation/relax/affirmation), data-aware replies, breathing guidance, journal prompts, affirmations. No diagnosis.
11. **Recommendations:** per-emotion activity suggestions driven by the user's own top emotions.
12. **Wellness & Relaxation:** guided breathing (×2), meditation timer, focus timer, gratitude journal, daily affirmation, guided reflection, Calm Mode overlay, synthesized rain/ocean/nature sounds, weekly goals and streaks.
13. **Achievements:** badges computed from real activity (first check-in, streaks, detections, journaling, gratitude, meditation and breathing sessions).
14. **Reports:** monthly summary + Monthly Emotion Story, CSV/JSON export, range CSV, printable PDF report.
15. **Notifications:** preference toggles (daily check-in, weekly summary, streak, journal, wellbeing) and an updates list with unread badge.
16. **Settings:** profile edit, dark/light themes, permission status/requests, data export, delete records, delete account & data (with confirmations).

### 4.2 Non-functional requirements
- **Privacy:** all data stays in the browser; camera/mic only on explicit user action; text is only stored as a detection detail when the user runs an analysis (clearable).
- **Performance:** face analysis throttled (~750 ms/frame batch), charts rebuilt on change, records capped at 400 with slicing on save.
- **Usability/accessibility:** labelled inputs, focus-visible outlines, keyboard-operable controls, aria-live chat/toasts.
- **Compatibility:** evergreen desktop/mobile browsers; `localhost`/HTTPS required for camera/mic.
- **Maintainability:** single data layer (`addDetection` → one store → all views re-render from it).

---

## 5. System Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Browser UI (single-page app, 15 views, sidebar navigation)  │
│  Dashboard · Check-in · Results · Journal · Analytics ·      │
│  Calendar · Insights · Assistant · Recommendations ·         │
│  Wellness · Relaxation · Achievements · Reports ·            │
│  Notifications · Settings                                    │
└──────────────┬───────────────────────────────────────────────┘
               │  renderAll() re-renders every view from records
┌──────────────▼───────────────────────────────────────────────┐
│  Unified data layer (script.js)                              │
│  addDetection(source, scores, detail, extra)                 │
│  records: id, ts, userId, source(manual/face/text/voice),    │
│           emotion, confidence, scores{7}, detail, note,      │
│           trigger, correctedEmotion                          │
└──────────────┬───────────────────────────────────────────────┘
               │  per-user localStorage keys
┌──────────────▼───────────────────────────────────────────────┐
│  Browser storage                                             │
│  detections:<user> · stats · users · session · journal       │
│  gratitude · chat · notification prefs · activities · theme  │
│  (Production design: SUPABASE-SCHEMA.sql — same field shape, │
│   PostgreSQL tables + RLS approximating per-user keys)       │
└──────────────────────────────────────────────────────────────┘
Detection engines: face-api.js (real model) · lexicon scorer ·
Transformers.js wav2vec2 ONNX voice model (heuristic fallback) · manual check-in form
```

**Flow example:** user logs a check-in → one record is saved → dashboard KPIs, distribution/timeline charts, calendar, insights, recommendations, achievements and reports all recompute from that same record set.

---

## 6. Database Design

Current implementation (browser): per-user keys in `localStorage`:

| Key | Contents |
|---|---|
| `emoVisionDetectionsV1:<userId>` | Unified emotion records (see §5) |
| `emoVisionStatsV1:<userId>` | Face-scan counter |
| `emoVisionUsersV1` | Accounts (name, email, hashed password — demo hash) |
| `emoVisionSessionV1` | Logged-in session |
| `emoVisionJournalV1:<userId>` | Journal entries |
| `emoVisionGratitudeV1:<userId>`, `emoVisionChatV1:<userId>` | Gratitude notes, chat history |
| `emoVisionNotifPrefsV1`, `emoVisionThemeV1`, `emoVisionViewV1` | Preferences |

Production design (`SUPABASE-SCHEMA.sql`, included with the project): PostgreSQL tables `profiles`, `emotion_entries`, `mood_journals`, `emotion_analysis`, `emotion_triggers`, `wellness_activities`, `activity_completions`, `achievements`, `user_settings`, `notifications` — with UUID primary keys, foreign keys to `auth.users`, timestamps, indexes on `(user_id, created_at)`, and Row-Level Security policies `auth.uid() = user_id` on every table. Migrating means swapping the storage functions for Supabase queries; no screen changes are required.

---

## 7. Module Description

1. **Authentication module** — sign-up/login/logout, forgot-password reset (demo flow), demo account, guest mode, session persistence, per-user data keys, greeting/profile sync.
2. **Dashboard module** — greeting/date, 4 real-data KPIs, weekly trend (bar) and distribution (doughnut) charts, recent history, computed weekly insight + recommended activity, Quick Calm entry.
3. **Face detection module** — `getUserMedia` webcam, TinyFaceDetector + FaceLandmark68 + FaceExpressionNet, mirrored bounding-box overlay, live 7-emotion probabilities, dominant-emotion deduplicated logging, scan counter, simulation fallback with explicit labeling when camera/model is unavailable.
4. **Text sentiment module** — lexicon scoring per emotion, polarity (−1…+1) meter, subjectivity estimate (pronoun ratio + exclamation), token highlighting, recent predictions, sample sentences.
5. **Voice module** — microphone waveform (Web Audio analyser), volume meter, autocorrelation pitch estimate; recorded audio is classified every few seconds by a pretrained wav2vec2 speech-emotion model (ONNX, quantized, via Transformers.js; labels mapped to the app's 7 emotions), with the volume/pitch heuristic shown only until the model loads or if it fails. Includes recording playback via `MediaRecorder` and a save-to-log button.
6. **Manual check-in module** — name/greeting, 8 mood chips + custom text, intensity slider (1–5), journal note, trigger select; blended scores (lexicon × intensity) saved as one record.
7. **Support & Boost + feedback** — joke/quote/music choices with regenerate, 4-4-4 breathing widget, Good/Better/Worst post-boost feedback logged as its own record.
8. **Results module** — latest detection spotlight with full probability breakdown and one-tap correction (saves `correctedEmotion`, updates all analytics).
9. **Journal module** — CRUD entries (date-time, mood, reflection), search, mood filter, private local storage.
10. **Calendar module** — monthly grid with emoji day cells, month navigation, selected-day detail combining detections + journal.
11. **Analytics module** — distribution/timeline/wheel charts, 28-day strip, 8-week weekday heatmap, trigger analysis bars, daily timeline (clickable → Results), log table with search, per-record delete, CSV/JSON/range exports, 7D/30D/3M/Custom + emotion + method filters. All figures are recomputed from records on every change.
12. **Insights engine** — eight computed insights (frequency, trends, comparisons, consistency, triggers, pattern shift, weekday forecast with stated uncertainty, reflection suggestion), each showing its evidence window.
13. **Assistant module** — rule-based supportive chat aware of the user's latest/top mood, streak and week summary; breathing, journal-prompt, affirmation and activity responses; quick-prompt chips; persisted history.
14. **Recommendations module** — per-emotion activity cards driven by the user's most frequent emotions.
15. **Wellness module** — daily affirmation (date-seeded + shuffle), gratitude journal, guided reflection prompt, goals/streaks summary, evening wind-down.
16. **Relaxation module** — second guided-breathing widget, meditation timer (with completion chime), focus timer, generated rain/ocean/nature soundscapes (Web Audio, no audio files), session timer, activity recording.
17. **Achievements module** — 13 badges evaluated from real counts (detections, streaks, journal, gratitude, meditation/breathing sessions, weekly goal, positive week).
18. **Reports module** — monthly at-a-glance summary, Monthly Emotion Story (most recorded emotion, weekly highlights, distribution, journal highlights, activity counts, reflections), CSV/range-CSV/JSON exports, printable PDF report.
19. **Notifications module** — preference toggles and computed updates (check-in reminder, streak, weekly summary, goal progress, journal/wellbeing reminders) with unread badge.
20. **Settings module** — profile edit (synced to auth + greeting), dark/light theme, camera/microphone permission status and requests, data export, delete detections, delete account & all data.

---

## 8. Algorithms

**Text scoring:** tokenize `[a-z']+`; count hits in per-emotion lexicons and in positive/negative polarity sets; polarity = (pos−neg)/(pos+neg); emotion scores = smoothed hit distribution; confidence scaled by dominant hits/total. Subjectivity from first-person pronoun ratio + exclamation presence.

**Face:** every ~750 ms run TinyFaceDetector → FaceLandmark68 → FaceExpressionNet; normalize the 7 expression probabilities; mirror-map the bounding box to the displayed video (`object-fit: cover` scaling); log a record only when the dominant emotion changes (prevents duplicates).

**Voice:** recorded audio is decoded, resampled to 16 kHz, and the last ~4 seconds are classified by a wav2vec2 speech-emotion ONNX model; pitch is estimated by autocorrelation over a 2048-sample frame (70–400 Hz) for display, and RMS volume/pitch heuristics provide an instant fallback label while the model loads or if it fails.

**Insights:** all aggregates are direct queries over the record list — counts, shares, week-vs-previous-week comparisons, distinct-day streaks, halves comparison (pattern shift), and same-weekday positive shares for the forecast (with explicit low-data messaging).

**Charts update path:** any new/corrected/deleted record calls the central `renderAll()`, which re-renders KPIs, charts, wheel, calendar, insights, achievements, notifications and reports from the same array — guaranteeing consistency across pages.

---

## 9. Testing

Tested manually in Chrome (headless + in-app browser) against the running app:

| # | Test | Expected | Result |
|---|---|---|---|
| 1 | First visit | Login gate appears | ✅ Pass |
| 2 | Sign up (mismatched passwords) | Inline error, no account | ✅ Pass |
| 3 | Sign up → reload | Session persists, greeting shows user name | ✅ Pass |
| 4 | Wrong password login | “Incorrect password” error | ✅ Pass |
| 5 | Forgot password → reset → login with new password | Old password rejected, new accepted | ✅ Pass |
| 6 | Demo account / Guest | Instant entry; guest can still log in later | ✅ Pass |
| 7 | Per-user isolation | Guest’s check-in absent from new user’s records | ✅ Pass |
| 8 | Start camera | Model loads → “Live”, scan counter increments; errors fall back to labeled simulation | ✅ Pass |
| 9 | Text analysis (“Horrible experience…”) | Negative, ~73%, Sad, polarity −1.00, tokens highlighted | ✅ Pass |
| 10 | Microphone | Waveform + volume react; permission-denied handled gracefully; recording playback created on stop | ✅ Pass (playback path) |
| 11 | Manual check-in (mood + intensity 5 + note + trigger) | Record saved with trigger; goal 1/5; log shows note | ✅ Pass |
| 12 | Correction on Results | Latest emotion updates everywhere; “corrected” note shown | ✅ Pass |
| 13 | Journal create → edit → delete | Persists, search/filter work | ✅ Pass |
| 14 | Calendar month navigation + day click | Label changes; day detail lists records | ✅ Pass |
| 15 | Analytics filters (7D, emotion=Sad) | Counts/log restricted correctly; heatmap 56 cells; trigger card shows recorded trigger | ✅ Pass |
| 16 | Assistant (“I feel stressed.”) | Empathetic reply with breathing guidance referencing user data | ✅ Pass |
| 17 | Meditation timer (fast-forwarded) | Completion recorded; Mindful Minute badge unlocked | ✅ Pass |
| 18 | Relaxation sounds + focus timer | Rain plays (Web Audio), session timer runs, stop records activity | ✅ Pass |
| 19 | Exports | CSV/JSON download; range CSV subset; PDF opens print view | ✅ Pass |
| 20 | Themes | Dark navy default; light cream toggle; persisted | ✅ Pass |
| 21 | All 15 sidebar pages | Each view shows its blocks, active state correct | ✅ Pass |
| 22 | Console | No page errors (only favicon 404 from the static server) | ✅ Pass |

---

## 10. Results & Screenshots to Capture

Final verification screenshots were taken during development (login gate, dark dashboard with greeting/KPIs/charts, check-in with boost result, assistant conversation, Calm Mode). For the submitted report, capture these figures from the running app:

1. Login gate → 2. Dashboard (dark) → 3. Emotion Check-in (method tiles) → 4. Live face view with probability bars → 5. Text analysis result → 6. Analytics (distribution + timeline) → 7. Mood Calendar (month) → 8. AI Insights → 9. AI Assistant chat → 10. Wellness / Relaxation → 11. Achievements → 12. Monthly report print preview.

---

## 11. Limitations & Future Scope

**Current limitations**
- Text classification is a transparent lexicon demo (not a trained NLP model); voice uses a pretrained wav2vec2 model and remains an estimate, not a diagnosis; face expressions are estimates and can misread under poor lighting/angles.
- Storage is browser-local (per-user keys in `localStorage`); accounts do not sync across devices in this build.
- Voice pitch autocorrelation is a rough estimator; relaxation sounds are synthesized ambience, not recorded audio libraries.

**Future scope**
- Migrate the data layer to Supabase (schema included) for real multi-device sync and secure auth.
- Replace the lexicon text engine with a pretrained transformer sentiment model and upgrade to larger/fine-tuned wav2vec2 variants or MediaPipe blendshapes behind the same scoring interface.
- Android packaging (Capacitor) using the same web assets.
- Optional clinician-export summaries and anonymized research exports with consent.

---

## 12. Conclusion

EmotionAI delivers a realistic, integrated emotion-tracking platform: four detection methods feed one consistent record system; every page — dashboard, journal, calendar, analytics, insights, assistant, recommendations, wellness, achievements, reports, notifications, settings — reads from that single source of truth, so numbers are always computed from the user's actual data. The project demonstrates practical skills across UI engineering, browser AI models, audio processing, data visualization, authentication, and product design, and is documented (including a production Supabase schema) for extension into a deployed service.

---

## References & Credits

- face-api.js — https://github.com/justadudewhohacks/face-api.js (TinyFaceDetector, FaceLandmark68, FaceExpressionNet)
- Chart.js — https://www.chartjs.org
- Web Audio API / getUserMedia — MDN Web Docs
- Russell, J. A. (1980). *A circumplex model of affect.* Journal of Personality and Social Psychology. (valence × arousal wheel design)
- Reference product screenshots studied for design/feature inspiration (internal study set of 16 emotion/sentiment dashboards) — implementation is original.
- Fonts: Inter (Google Fonts). Icons: system emoji.

*How to run:* `python -m http.server 8765` in this folder, then open http://localhost:8765/ — use the demo account button or Continue as guest for an instant tour.
