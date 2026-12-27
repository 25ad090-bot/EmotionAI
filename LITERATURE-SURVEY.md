# Literature Survey

## Emotion Visualization Dashboard

**EmotionAI — Intelligent Emotion Visualization & Wellbeing Platform**

| Field | Detail |
|---|---|
| Project Title | Emotion Visualization Dashboard (EmotionAI – Intelligent Emotion Visualization & Wellbeing Platform) |
| Student Name | _[Your Name]_ |
| Register / Roll No. | _[Your Register Number]_ |
| Class / Branch | _[Class & Branch]_ |
| Guide / Faculty | _[Guide Name]_ |
| Institution | _[College Name]_ |
| Academic Year | 2025–26 |

---

## Abstract

This literature survey reviews the scientific and technical foundations underlying the EmotionAI platform, an application that detects emotions through four complementary channels — facial expressions (webcam), written text, voice, and manual self-report — and unifies them into one record system for tracking, visualization, insight generation, and wellbeing support. The survey covers (i) psychological models of emotion, from discrete "basic emotion" theories to dimensional circumplex models; (ii) facial expression recognition, including benchmark datasets, single-shot detectors, and validity critiques; (iii) text sentiment and emotion analysis, contrasting lexicon-based methods with modern transformer models; (iv) speech emotion recognition, from hand-crafted acoustic features (GeMAPS) and acted corpora (IEMOCAP, RAVDESS) to self-supervised wav2vec2 representations runnable on-device; (v) ecological momentary assessment and digital mood tracking; (vi) information visualization for emotional data; (vii) gamification for sustained engagement; and (viii) privacy, ethics, and the limits of inferring inner states from observable signals. The survey closes with a comparative analysis of the approaches and identifies the research gap that EmotionAI addresses: a single, honest, multi-modal pipeline in which every detection — however obtained — is stored once, corrected by the user when needed, and reused consistently across analytics, journaling, insights, and reports, backed by a server-side SQLite database with a matching Supabase PostgreSQL schema for production deployment. Twenty-four key sources are reviewed and cited.

**Keywords:** affective computing, emotion recognition, facial expression analysis, sentiment analysis, speech emotion recognition, wav2vec2, mood tracking, ecological momentary assessment, information visualization, digital wellbeing.

---

## 1. Introduction

Emotion is central to human experience, learning, and health, yet most people experience their emotional life as an unexamined stream of moments rather than as data they can reflect on. The growth of affective computing — the field named by Picard [4] for systems that recognize, interpret, and respond to human affect — has made it possible for ordinary browsers and phones to estimate emotions from faces, voices, and text. At the same time, psychology has long warned that such estimates are context-dependent and probabilistic [6]. A credible student project in this space must therefore do two things well: use genuinely capable detection technology, and present its outputs honestly as estimates that support self-reflection rather than as diagnoses.

This survey examines the literature that informs each layer of EmotionAI:

1. **Emotion theory** — what an "emotion label" even means (Sections 2).
2. **Codified signals** — face, text, and voice recognition research (Sections 3–5).
3. **Self-report science** — ecological momentary assessment (EMA) and digital mood tracking (Section 6).
4. **Representation** — how emotional data should be visualized (Section 7).
5. **Engagement and ethics** — gamification, privacy, and validity limits (Sections 8–9).

Section 10 compares the major technical approaches side by side, Section 11 states the research gap, and Section 12 concludes.

---

## 2. Theoretical Foundations: How Emotion Is Modelled

### 2.1 Discrete (basic) emotion theories

Ekman's influential argument [2] holds that a small set of *basic emotions* — happiness, sadness, anger, fear, surprise, and disgust — are universal, evolved, and expressed through distinctive facial configurations. Plutchik's psychoevolutionary model [3] similarly proposes eight primary emotions arranged on a wheel (joy, trust, fear, surprise, sadness, disgust, anger, anticipation), combinable into blends. Discrete models are pragmatic for software: each detection outputs one category from a fixed label set, which is exactly the interface of commercial datasets (e.g., FER2013 [7]) and of EmotionAI's seven categories (happy, sad, angry, fearful, surprised, neutral, disgusted — the six Ekman emotions plus neutral).

### 2.2 Dimensional models: the circumplex and core affect

Russell's circumplex model [1] represents affect in a continuous two-dimensional space spanned by **valence** (pleasant–unpleasant) and **arousal** (activation–deactivation); emotions occupy points or regions in this space (e.g., excitement = pleasant + high arousal; calm = pleasant + low arousal). Dimensional models capture blends and intensity that discrete labels miss, and they make plotting trivial — every record is a point. EmotionAI adopts this view directly: its Emotion Wheel plots every stored record at its category's valence/arousal coordinates (with small deterministic jitter), and insights discuss tendencies in these terms. Barrett and Russell's later work on *core affect* [1] further separates momentary core affect from constructed emotional episodes, reminding designers that a single label is a simplification.

### 2.3 Appraisal and affective computing

Scherer's component-process theory [5] treats emotion as a sequence of appraisals (novelty, goal conduciveness, coping potential) producing synchronized changes in physiology, expression, and feeling. Picard's *Affective Computing* [4] translated such ideas into an engineering program:sense the signal, model the state, and respond helpfully. Two design lessons follow for EmotionAI. First, *triggers matter*: the same pounding heart can be excitement or fear depending on appraisal, so the app records user-reported triggers alongside labels. Second, *responses should be supportive, not clinical*: recommendations (breathing, journaling, a walk) are framed as reflections aids, never as treatment.

### 2.4 The validity critique

Barrett et al. [6] reviewed hundreds of studies and concluded that facial movements alone do not reliably reveal emotional states: people scowl when concentrating, smile when miserable, and the same configuration serves many functions; context, culture, and perceiver expectations dominate. This critique does not make expression recognition useless — it makes *how results are presented* crucial. EmotionAI therefore labels outputs as estimates, invites user correction (stored as `correctedEmotion`), and pairs machine estimates with self-report rather than replacing it. This stance, unusual in student demos, is a deliberate contribution of the project (Section 11).

---

## 3. Facial Emotion Recognition

### 3.1 Detection then recognition

Practical face analysis is a two-stage pipeline: localize faces, then classify expression. Single-shot detectors such as SSD [8] evaluate the image once with multi-scale default boxes, enabling real-time CPU inference — the reason browser libraries can run at interactive rates. The face-api.js library [9] bundles a TinyFaceDetector (an SSD-style lightweight detector), a 68-point landmark alignment network, and a face-expression network producing seven probabilities (neutral, happy, sad, angry, fearful, disgusted, surprised). EmotionAI uses exactly this stack in the browser, drawing a mirrored bounding box and updating probability bars every frame; when the camera or model is unavailable it falls back to a *clearly labeled* simulation so demos never fake a result silently.

### 3.2 Benchmark datasets and their limits

FER2013 [7] — 35,887 small grayscale images labeled with seven emotions, collected via image search — became the standard classroom benchmark. Its lessons are sobering: images are noisy and mislabeled, poses vary, and human agreement is only about 65–70%. Models reporting >90% on FER2013 typically exploit dataset regularities (posed, frontal, adult, well-lit faces) that rarely hold in a hostel room with a moving webcam. The broader literature therefore emphasizes *in-the-wild* variability: occlusion, pose, illumination, age, and culture all degrade performance. EmotionAI's UI explicitly instructs users to face the camera in good lighting, and its documentation states that expressions are estimates — aligning with Barrett et al. [6].

### 3.3 Implications for EmotionAI

Facial estimates are best treated as one *vote* among several modalities, weighted by self-report. The app logs face detections only when the dominant emotion changes (avoiding duplicate spam), stores full probability vectors for later analysis, and lets users correct any label. Future work (MediaPipe-style blendshape coefficients) could expose finer facial actions — lip tightening, brow lowering — which map more defensibly onto appraisal components [5] than onto emotion names.

---

## 4. Text Sentiment and Emotion Analysis

### 4.1 From opinion mining to emotion classification

Pang and Lee's survey [10] defined the modern problem: classify text polarity (positive/negative/neutral) and, more finely, the emotion it expresses. Liu [11] systematized opinion mining — subjectivity analysis, aspect-level sentiment, and lexicon construction. Three technical generations emerged:

1. **Lexicon/rule-based methods** score words from curated lists. VADER [12], tuned for social media, combines a valence lexicon with rules for punctuation, capitalization, and intensifiers, achieving competitive accuracy with full transparency. The NRC Emotion Lexicon (EmoLex) [13] crowdsourced word–emotion associations (anger, fear, joy, sadness, etc.), enabling fine-grained emotion scoring by counting lexicon hits.
2. **Classical machine learning** (TF-IDF + logistic regression/SVM) learns weights from labeled corpora — strong when training data matches the domain, brittle otherwise.
3. **Transformer models** [18], pre-trained on billions of tokens and fine-tuned per task, currently dominate benchmarks but are opaque and heavier.

### 4.2 EmotionAI's choice and rationale

EmotionAI's text module follows the lexicon tradition deliberately: per-emotion word lists are scored, polarity is computed as (positive − negative)/(positive + negative), and subjectivity is estimated from first-person pronoun ratio and exclamation. Every analyzed word is highlighted green/red in the UI, so a student can *explain* any prediction word-by-word in a viva — a transparency transformers cannot offer. The project ships a companion dataset (`dataset/text_emotion_dataset.csv`, 112 hand-labeled sentences) on which learners can train a TF-IDF/logistic model and empirically compare it with the lexicon scorer, turning the module into a teaching instrument. The known limitation — sarcasm, negation scope, and cultural idiom — is documented in the report; replacing the lexicon with a fine-tuned transformer behind the same interface is listed as future work.

---

## 5. Speech Emotion Recognition (SER)

### 5.1 Acoustic features: the GeMAPS standard

Speech carries emotion in prosody — pitch, intensity, timbre, and timing. Eyben et al.'s GeMAPS [14] defined a minimal, physiologically grounded set of 62 acoustic parameters (fundamental frequency percentiles, loudness, jitter/shimmer, spectral slopes, MFCCs) designed for affective computing. Classical SER pipelines extract such features and classify with SVMs or small neural nets. EmotionAI's *fallback* path is a miniature of this tradition: RMS volume plus autocorrelation pitch, mapped heuristically to a label and honestly marked "(heuristic)".

### 5.2 Corpora: IEMOCAP and RAVDESS

Progress depends on emotional speech corpora. IEMOCAP [15] recorded dyadic, improvised and scripted interactions with motion-capture, yielding naturalistic (but still acted) emotional speech across four categories. RAVDESS [16] offers 1,440 acted vocal emissions (speech and song) from 24 actors in eight emotions — valuable for benchmarking, but its exaggerated, studio-clean portrayals generalize poorly to a dorm-room microphone. Both corpora teach the same lesson: *acted* emotion ≠ *felt* emotion, so SER accuracy on benchmarks overstates field performance.

### 5.3 Self-supervised representations: wav2vec2

Baevski et al.'s wav2vec 2.0 [17] pretrains a convolutional feature encoder and transformer over ~960 hours of unlabeled speech with a contrastive masked-prediction objective; fine-tuning a classification head on emotional corpora then yields state-of-the-art SER without hand-crafted features. Quantized ONNX exports of wav2vec2 emotion models now run in browsers via Transformers.js [18] — the exact stack EmotionAI uses: recorded microphone audio is decoded, resampled to 16 kHz, and the last ~4 seconds classified by a wav2vec2 model (≈90 MB quantized, six labels mapped onto the app's seven emotions). The heuristic remains only while the model downloads or if it fails. This makes EmotionAI, to our knowledge, a rare *student* project deploying genuine pretrained SER in-browser rather than faking it with loudness rules.

---

## 6. Mood Tracking, EMA, and Digital Wellbeing

### 6.1 Ecological momentary assessment (EMA)

Shiffman et al. [19] established EMA as the gold standard for capturing experience *in situ*: brief self-reports prompted in daily life, minimizing recall bias compared with retrospective questionnaires. Trull and Ebner-Priemer [20] extended this into *ambulatory assessment* — combining self-report with physiology and behavior over time. EmotionAI's manual check-in is a deliberate mini-EMA: one tap (or a few keystrokes) at the moment of feeling, with optional trigger context, exactly the low-burden protocol EMA research recommends.

### 6.2 Digital phenotyping and commercial mood apps

Insel [21] coined *digital phenotyping* for continuous, passive measurement of behavior via phones. Commercial mood trackers (daily emoji check-ins, streaks, simple charts — the lineage EmotionAI's predecessor followed) prove users will log moods habitually when friction is near zero. The literature also warns of *reactivity* (logging changes the logged), adherence decay after novelty, and privacy risk when mood data leaves the device. EmotionAI responds with: one-tap capture, on-device storage, correction-friendly design, and streaks that reward *consistency of checking in*, never positivity of feeling (Section 8).

---

## 7. Visualizing Emotional Data

Munzner's framework [22] — analyze the task, encode with the right channels, validate perceptually — maps cleanly onto EmotionAI's views:

- **Distribution (doughnut/bar):** "what do I mostly feel?" — identity-channel color per emotion.
- **Trends (line/bar over time):** "how is it changing?" — position on a common scale, the most accurate perceptual channel.
- **Circumplex scatter:** "where do my moments live?" — valence × arousal placement inherited from Russell [1], showing e.g. a drift from high-arousal anger toward calm.
- **Heatmap calendars:** weekday × week grids exploiting spatial memory; darker cells = denser recording days.
- **Timeline (morning/afternoon/evening/night):** respects diurnal rhythm research rather than flattening the day.

A recurring principle is *show the evidence*: every insight card displays its date range and record count, and every KPI is recomputed from stored records at render time — no hard-coded numbers anywhere in the application.

---

## 8. Gamification and Sustained Engagement

Deterding et al. [23] defined gamification as the use of game-design elements (points, badges, streaks, progress bars) in non-game contexts, and cautioned that poorly aligned incentives produce mechanic-chasing instead of behavior change. EmotionAI applies this selectively: achievements unlock for *actions* (first check-in, 3-day streak, completed meditation, journal entry) — never for reporting positive emotions — and the weekly goal counts check-ins rather than good moods. This design choice, grounded in both Deterding [23] and EMA adherence research [19][20], avoids punishing users for honest negative reports, a flaw in apps that visually "reward" happiness.

---

## 9. Privacy, Ethics, and Validity

Mittelstadt [24] argues that high-level AI ethics principles cannot guarantee ethical practice without domain-specific safeguards. For emotion technology the safeguards are concrete:

1. **Estimates, not diagnoses.** Following Barrett et al. [6], the UI repeatedly states that predictions are estimates; the assistant never diagnoses and redirects distress toward human support.
2. **Consent and minimization.** Camera/microphone start only on explicit button press; text is stored only as the detection detail of an analysis the user chose to save; data is stored per-user in the server SQLite database when served by the Node server (browser `localStorage` remains only as a static-hosting fallback); account/data deletion is one tap in Settings.
3. **Cultural humility.** Expression and prosody norms vary by culture, age, and neurotype; a model trained on acted Western corpora [15][16] will misread many users. Correction controls and multi-modal redundancy are the pragmatic mitigations.
4. **No emotional blackmail by design.** Streaks and badges (Section 8) never penalize negative moods.

The included `SUPABASE-SCHEMA.sql` extends this stance to a production backend: per-user Row-Level Security policies (`auth.uid() = user_id`) so that even server-side, one user's emotional history is never readable by another.

---

## 10. Comparative Analysis

| Approach | Modality | Core method | Strengths | Limitations | Role in EmotionAI |
|---|---|---|---|---|---|
| Ekman basic emotions [2] | Theory | 6 universal categories | Simple label set; matches FER datasets | Ignores blends/intensity; universality contested [6] | 7-category label schema (+ neutral) |
| Circumplex model [1] | Theory | Valence × arousal space | Captures blends; plottable; intensity-aware | Loses discrete nuance (fear vs anger) | Emotion Wheel + valence/arousal fields |
| face-api.js FER [8][9] | Face (webcam) | SSD-style detection + expression CNN | Real-time, free, on-device | Posed-face bias; lighting sensitivity [6][7] | Live face module (primary detector) |
| Lexicon scoring (VADER/EmoLex style) [12][13] | Text | Word–emotion lists + rules | Transparent, explainable, zero training | Sarcasm/negation errors | Text module (with token highlighting) |
| Transformer classifiers [18] | Text | Pretrained LM fine-tuning | Highest benchmark accuracy | Opaque; heavier; needs labeled data | Future replacement; dataset provided to train one |
| GeMAPS + SVM (classical SER) [14] | Voice | 62 acoustic features | Interpretable; tiny models | Weak on naturalistic speech | Fallback heuristic's intellectual ancestor |
| wav2vec2 SER [17] | Voice | Self-supervised speech representations | SOTA accuracy; transfer across speakers | ~90 MB model; acted-corpus bias [15][16] | Primary voice classifier (ONNX in browser) |
| EMA diary [19][20] | Self-report | In-moment prompted ratings | Ecological validity; no inference | Burden; reactivity; adherence decay | Manual check-in + journal + triggers |
| Gamified tracking [23] | Engagement | Badges, streaks, goals | Sustains habits | Can feel coercive if mis-aligned | Achievements reward actions, not positivity |

The table makes the design logic explicit: no single row is trustworthy alone (Barrett's critique applies to face; acted corpora limit voice; lexicons miss sarcasm), so EmotionAI *triangulates* — four capture methods, one store, user correction, and self-report always available as ground truth for reflection.

---

## 11. Research Gap and Contribution

**Gap.** Student and hobbyist emotion tools typically (a) demo a single modality, (b) present model outputs as facts, (c) hard-code or fake analytics, or (d) discard history after the demo. Research systems, conversely, rarely offer a complete, usable product with journaling, calendars, insights, and wellbeing activities.

**EmotionAI's contribution** is integration with honesty:

1. **Unified multi-modal records** — face (real model), text (explainable lexicon), voice (pretrained wav2vec2), and manual check-ins all write the same schema (`userId, source, emotion, confidence, scores, detail, trigger, correctedEmotion`), and every dashboard, chart, calendar, insight, and report reads from that single source.
2. **Correction as a first-class citizen** — users can override any AI label; corrections propagate to all analytics, modeling the human-in-the-loop stance the validity literature demands [6].
3. **Evidence-bound insights** — frequency, trends, trigger analysis, pattern shift, and a weekday forecast with stated uncertainty are computed from the user's own records with date-range evidence; nothing is invented.
4. **Private persistence with a production path** — per-user SQLite storage on the Node server today (accounts, detections, journal, gratitude, chat, and settings synced via API), with a complete Supabase schema (10 tables, indexes, RLS) ready for multi-device cloud deployment tomorrow.
5. **Engagement without emotional coercion** — gamification rewards the act of checking in, including on sad days [19][23].

---

## 12. Conclusion

The literature converges on a balanced verdict: modern models can estimate emotion from face, text, and voice well enough to support reflection, but not well enough to replace it. EmotionAI is built precisely on that verdict — capable detectors (in-browser face-expression CNNs and a wav2vec2 speech model), transparent text scoring, and rigorous EMA-style self-report, all feeding one honest, correctable record system that visualizes patterns without overstating them. The survey above shows that every major screen of the application traces to peer-reviewed foundations: Russell's circumplex for the wheel [1], Ekman's categories for the labels [2], SSD and FER research for the camera [7][8], VADER/EmoLex for text [12][13], GeMAPS corpora and wav2vec2 for voice [14]–[17], EMA for the check-in ritual [19][20], Munzner's visualization principles for the charts [22], Deterding's gamification cautions for the badges [23], and Mittelstadt's ethics framework for the privacy model [24]. Future work — transformer text classification, larger SER models, MediaPipe blendshapes, and Capacitor mobile packaging — extends the same architecture rather than replacing it; the included Supabase schema (Row-Level Security) provides the production migration path from the current SQLite server.

---

## References

[1] J. A. Russell, "A circumplex model of affect," *Journal of Personality and Social Psychology*, vol. 39, no. 6, pp. 1161–1178, 1980.

[2] P. Ekman, "An argument for basic emotions," *Cognition & Emotion*, vol. 6, no. 3–4, pp. 169–200, 1992. DOI: 10.1080/02699939208411068.

[3] R. Plutchik, *Emotion: A Psychoevolutionary Synthesis*. New York, NY, USA: Harper & Row, 1980.

[4] R. W. Picard, *Affective Computing*. Cambridge, MA, USA: MIT Press, 1997.

[5] K. R. Scherer, "What are emotions? And how can they be measured?" *Social Science Information*, vol. 44, no. 4, pp. 695–729, 2005.

[6] L. F. Barrett, R. Adolphs, S. Marsella, A. M. Martinez, and S. D. Pollak, "Emotional expressions reconsidered: Challenges to inferring emotion from human facial movements," *Psychological Science in the Public Interest*, vol. 20, no. 1, pp. 1–68, 2019.

[7] I. J. Goodfellow et al., "Challenges in representation learning: A report on three machine learning contests," *ICML Workshop on Unsupervised and Transfer Learning*, 2013. arXiv:1307.0416. (FER2013 dataset.)

[8] W. Liu, D. Anguelov, D. Erhan, C. Szegedy, S. Reed, C.-Y. Fu, and A. C. Berg, "SSD: Single Shot MultiBox Detector," in *Proc. European Conference on Computer Vision (ECCV)*, LNCS 9905, pp. 21–37, 2016. DOI: 10.1007/978-3-319-46448-0_2.

[9] justadudewhohacks, *face-api.js: JavaScript API for face detection and face recognition in the browser*. GitHub repository. [Online]. Available: https://github.com/justadudewhohacks/face-api.js (accessed Dec. 2026).

[10] B. Pang and L. Lee, "Opinion mining and sentiment analysis," *Foundations and Trends in Information Retrieval*, vol. 2, no. 1–2, pp. 1–135, 2008. DOI: 10.1561/1500000011.

[11] B. Liu, *Sentiment Analysis and Opinion Mining*. San Rafael, CA, USA: Morgan & Claypool, 2012.

[12] C. J. Hutto and E. Gilbert, "VADER: A parsimonious rule-based model for sentiment analysis of social media text," in *Proc. 8th Int. AAAI Conf. Weblogs and Social Media (ICWSM)*, 2014.

[13] S. M. Mohammad and P. D. Turney, "Crowdsourcing a word–emotion association lexicon," *Computational Intelligence*, vol. 29, no. 3, pp. 436–465, 2013.

[14] F. Eyben et al., "The Geneva Minimalistic Acoustic Parameter Set (GeMAPS) for voice research and affective computing," *IEEE Transactions on Affective Computing*, vol. 7, no. 2, pp. 190–202, 2016. DOI: 10.1109/TAFFC.2015.2457417.

[15] C. Busso et al., "IEMOCAP: Interactive emotional dyadic motion capture database," *Language Resources and Evaluation*, vol. 42, no. 4, pp. 335–359, 2008. DOI: 10.1007/s10579-008-9076-6.

[16] S. R. Livingstone and F. A. Russo, "The Ryerson Audio-Visual Database of Emotional Speech and Song (RAVDESS): A dynamic, multimodal set of facial and vocal expressions," *PLOS ONE*, vol. 13, no. 5, e0196391, 2018. DOI: 10.1371/journal.pone.0196391.

[17] A. Baevski, Y. Zhou, A. Mohamed, and M. Auli, "wav2vec 2.0: A framework for self-supervised learning of speech representations," in *Advances in Neural Information Processing Systems*, vol. 33, 2020. arXiv:2006.11477.

[18] T. Wolf et al., "Transformers: State-of-the-art natural language processing," in *Proc. EMNLP 2020 System Demonstrations*, pp. 38–45, 2020. arXiv:1910.03771.

[19] S. Shiffman, A. A. Stone, and M. R. Hufford, "Ecological momentary assessment," *Annual Review of Clinical Psychology*, vol. 4, pp. 1–32, 2008. DOI: 10.1146/annurev.clinpsy.3.022806.091415.

[20] T. J. Trull and U. Ebner-Priemer, "Ambulatory assessment," *Annual Review of Clinical Psychology*, vol. 9, pp. 151–176, 2013.

[21] T. R. Insel, "Digital phenotyping: Technology for a new science of behavior," *JAMA*, vol. 318, no. 13, pp. 1215–1216, 2017. DOI: 10.1001/jama.2017.11295.

[22] T. Munzner, *Visualization Analysis and Design*. Boca Raton, FL, USA: CRC Press, 2014.

[23] S. Deterding, D. Dixon, R. Khaled, and L. Nacke, "From game design elements to gamefulness: Defining 'gamification'," in *Proc. 15th Int. Academic MindTrek Conf.*, pp. 9–15, 2011. DOI: 10.1145/2181037.2181040.

[24] B. D. Mittelstadt, "Principles alone cannot guarantee ethical AI," *Nature Machine Intelligence*, vol. 1, pp. 501–507, 2019. DOI: 10.1038/s42256-019-0114-4.
