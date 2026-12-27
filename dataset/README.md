# EmotionAI Dataset

Demo dataset for the EmotionAI mini project. **All records are synthetically generated** (deterministic, seed = 42) using templates — they are not collected from real people. Regenerate anytime with `python generate_dataset.py`.

## Files

| File | Rows | Description |
|---|---|---|
| `emotion_records.csv` | 397 | Unified detection records in the app's exact schema |
| `emotion_records.json` | 397 | Same records as JSON |
| `text_emotion_dataset.csv` | 112 | Hand-labelled sentences for the text module (16 per emotion) |
| `generate_dataset.py` | — | Reproducible generator (edit templates/weights, re-run) |

## emotion_records schema

| Column | Meaning |
|---|---|
| `record_id` | Unique id (`rec_00001`…) |
| `user_id` | `user_001` … `user_005` (anonymized demo users, ~69–90 records each) |
| `timestamp`, `date`, `time` | When the emotion was recorded (2026-10-27 → 2026-12-26) |
| `source` | `manual` (177) · `text` (116) · `face` (63) · `voice` (41) |
| `emotion` | happy (114) · neutral (92) · sad (63) · angry (47) · surprise (30) · fear (29) · disgust (22) |
| `confidence` | 0–1 estimate (manual highest, voice lowest) |
| `sentiment` | positive / neutral / negative derived from emotion |
| `trigger` | User-reported trigger for manual check-ins (Work, Study, Family, Health & Sleep, …) |
| `detail` | Note, analyzed text, face-scan summary, or voice pitch/volume summary |
| `corrected_emotion` | Empty normally; set on ~8% of rows where the user corrected the AI label |
| `valence`, `arousal` | Circumplex coordinates (−1…+1) with small jitter, used by the Emotion Wheel |

These columns map 1-to-1 onto the `emotion_entries` table in `../SUPABASE-SCHEMA.sql` (plus `scores` in the app's runtime records), so the CSV can be imported into Supabase/PostgreSQL directly (map `user_id` text → demo user UUIDs).

## text_emotion_dataset schema

`text, emotion, sentiment` — 16 hand-written sentences per emotion, balanced across happy, sad, angry, fearful, surprised, neutral, disgusted. Suitable for testing the lexicon analyzer in `../script.js` or training/evaluating a small text classifier (suggested split: 80/20 stratified by emotion).

## How to use

- **Excel/Sheets:** open either CSV to explore/filter.
- **Supabase:** create the schema from `../SUPABASE-SCHEMA.sql`, then import `emotion_records.csv` into `emotion_entries` (generate demo UUIDs for `user_001…005` first).
- **ML experiment:** train a TF-IDF + Logistic Regression classifier on `text_emotion_dataset.csv` and compare its predictions with the app's lexicon scorer.
- **Regenerate:** edit weights/templates in `generate_dataset.py` and re-run — output is deterministic.
