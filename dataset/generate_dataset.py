"""
EmotionAI dataset generator (deterministic, seed=42).

Creates, next to this script:
  - emotion_records.csv / emotion_records.json
      Unified detection records in the exact shape used by the app
      (mirrors the `emotion_entries` table in ../SUPABASE-SCHEMA.sql).
  - text_emotion_dataset.csv
      Hand-labelled sentences for the text sentiment/emotion module.

Run:  python generate_dataset.py
"""
import csv
import json
import os
import random
from datetime import datetime, timedelta

random.seed(42)
HERE = os.path.dirname(os.path.abspath(__file__))
NOW = datetime(2026, 12, 26, 10, 0, 0)  # fixed "today" so the dataset is stable

USERS = ["user_001", "user_002", "user_003", "user_004", "user_005"]
EMOTIONS = ["happy", "sad", "angry", "fear", "surprise", "neutral", "disgust"]
EMOTION_WEIGHTS = [0.30, 0.14, 0.10, 0.08, 0.08, 0.24, 0.06]
SOURCE_WEIGHTS = [0.45, 0.20, 0.25, 0.10]  # manual, face, text, voice
SOURCES = ["manual", "face", "text", "voice"]
VALENCE_AROUSAL = {
    "happy": (0.85, 0.55), "surprise": (0.25, 0.90), "neutral": (0.0, 0.0),
    "sad": (-0.70, -0.50), "fear": (-0.55, 0.75), "angry": (-0.85, 0.85), "disgust": (-0.60, 0.25),
}
SENTIMENT = {"happy": "positive", "surprise": "positive", "neutral": "neutral",
             "sad": "negative", "angry": "negative", "fear": "negative", "disgust": "negative"}
TRIGGERS = ["Work", "Study", "Family", "Friends & Social", "Health & Sleep", "Exercise", "Weather", "Other"]

TEXT_SAMPLES = {
    "happy": [
        "I am so happy today, everything went wonderfully well",
        "This exceeded my expectations, I am delighted",
        "What a joyful and amazing day with my friends",
        "I feel grateful and proud of what I accomplished",
        "Excellent news! I passed my exam with a great score",
        "Today made me smile so much, I love this feeling",
        "I am excited and grateful for this opportunity",
        "Wonderful surprise, I could not be happier",
        "Feeling cheerful and full of energy this morning",
        "Best day in a long time, I enjoyed every moment",
        "I am thrilled about my project presentation",
        "Pure joy — my hard work finally paid off",
        "I feel calm, happy and satisfied with life today",
        "Great results, I am really pleased and proud",
        "Happiness is spending time with people I love",
        "Everything feels perfect and beautiful today",
    ],
    "sad": [
        "I feel sad and lonely today",
        "Horrible experience, I am disappointed and upset",
        "I miss home and I keep crying",
        "Today was gloomy, I feel miserable and tired",
        "I am heartbroken and everything feels heavy",
        "I feel unhappy and alone in this difficult time",
        "A sad day, I have no energy and feel low",
        "I am depressed and nothing seems to cheer me up",
        "I miss my family so much it hurts",
        "Feeling down and sorrowful for no clear reason",
        "Tears keep coming, I feel broken inside",
        "I lost something important and I am grieving",
        "Lonely evening, I wish someone was here",
        "I feel disappointed in myself today",
        "This sadness is overwhelming and exhausting",
        "I feel hopeless and empty right now",
    ],
    "angry": [
        "I am furious about this unfair treatment",
        "This frustrating service made me very angry",
        "I hate being treated this way, it is infuriating",
        "I am annoyed and irritated by constant delays",
        "Rage is building up, I need to calm down",
        "I am mad at being ignored and disrespected",
        "This makes me angry and frustrated every day",
        "Unacceptable behavior, I am absolutely furious",
        "I feel wrath towards this dishonest person",
        "Constant interruptions are really annoying me",
        "I am irritated by the unfair rules here",
        "This stupid mistake makes me so angry",
        "I hate the disrespectful attitude I received",
        "Fury is rising because nobody listens to me",
        "I am angry about the broken promises",
        "This unfair decision makes me furious",
    ],
    "fear": [
        "I feel anxious about tomorrow's exam",
        "I am scared and worried about the results",
        "Panic is rising, I feel terrified",
        "I am nervous and uneasy about speaking publicly",
        "Fear of failure is making me anxious every night",
        "I feel frightened and insecure about the future",
        "Anxiety is making my heart race constantly",
        "I am worried something bad will happen",
        "Terrified of the dark and unknown sounds",
        "I feel panic whenever I think about the interview",
        "Nervousness is ruining my sleep every night",
        "I am afraid of disappointing my parents",
        "Uneasy feeling, something bad might happen",
        "Fear and worry are dominating my mind today",
        "I feel insecure and frightened about changes",
        "Anxious thoughts keep running through my head",
    ],
    "surprise": [
        "Wow, this result surprised me completely",
        "I am amazed and astonished by the news",
        "What an unexpected and shocking surprise",
        "Incredible! I never expected this to happen",
        "I am startled by how fast this happened",
        "Unbelievable turn of events, I am astounded",
        "Such an unexpected gift, I am speechless",
        "Wow, that was totally unexpected and amazing",
        "I am surprised and amazed by the sudden announcement",
        "Astonishing news came out of nowhere",
        "I did not see that coming, truly shocking",
        "What a surprising twist in events today",
        "Stunned silence, I cannot believe this surprise",
        "Unexpected success, I am completely amazed",
        "That result surprised everyone in the room",
        "Incredible surprise, my heart is racing with wonder",
    ],
    "disgust": [
        "This is disgusting and absolutely gross",
        "The dirty place revolted me completely",
        "I am disgusted by this repulsive behavior",
        "That smell was revolting and nasty",
        "Gross habits make me feel sick with disgust",
        "I find this dishonest act truly disgusting",
        "Repulsive conditions everywhere, I feel nauseous",
        "This nasty food was absolutely disgusting",
        "I am disgusted by the lack of hygiene here",
        "Revolting sight, I cannot stand looking at it",
        "The garbage everywhere is gross and disgusting",
        "Such a nasty smell, I almost vomited",
        "Disgusting treatment of animals makes me angry and sick",
        "I feel repulsed by this dirty environment",
        "This gross behavior is unacceptable and revolting",
        "Nasty and disgusting, I want to leave immediately",
    ],
    "neutral": [
        "Today was an ordinary day, nothing special happened",
        "I went to my classes and came back home",
        "It is a regular working day like any other",
        "I feel okay, neither happy nor sad",
        "Routine day today, mostly normal activities",
        "I ate lunch and continued my daily work",
        "Nothing unusual happened today, just a normal day",
        "I feel calm and neutral about everything today",
        "A typical day with classes and homework",
        "Mood is stable and everything is fine",
        "I spent the day studying and revising notes",
        "Average day, no strong feelings either way",
        "I am just going through my routine today",
        "Feeling neutral and relaxed, nothing to report",
        "Normal day, meetings and regular tasks",
        "I feel balanced and neither excited nor upset",
    ],
}

MANUAL_NOTES = {
    "happy": ["Accomplished my study goal today", "Great time with family", "Finished a difficult task", "Good news from a friend", "Lovely weather and a morning walk"],
    "sad": ["Missed home today", "Felt left out by friends", "Tough day, needed rest", "Bad sleep, low energy", "Argument with a close friend"],
    "angry": ["Stuck in traffic for an hour", "Frustrating meeting at work", "Unfair treatment today", "Technical problems all day", "Someone broke a promise"],
    "fear": ["Big presentation tomorrow", "Worried about exam results", "Uncertain about the future", "Health check-up coming up", "Deadline pressure building"],
    "surprise": ["Unexpected day off", "A friend visited suddenly", "Received an unexpected gift", "Sudden change of plans", "Found lost notes I needed"],
    "neutral": ["Regular routine day", "Classes and revision as usual", "Quiet day at home", "Completed daily tasks", "Nothing special happened"],
    "disgust": ["Dirty surroundings annoyed me", "Saw litter everywhere", "Unhygienic food place", "Bad smell near the hostel", "Rude behaviour witnessed"],
}


def pick_emotion():
    return random.choices(EMOTIONS, weights=EMOTION_WEIGHTS)[0]


def pick_source():
    return random.choices(SOURCES, weights=SOURCE_WEIGHTS)[0]


def make_record(idx, user, ts, emotion, source):
    if source == "manual":
        conf = round(random.uniform(0.85, 1.0), 3)
        detail = random.choice(MANUAL_NOTES[emotion])
        trigger = random.choice(TRIGGERS) if random.random() < 0.7 else ""
    elif source == "text":
        conf = round(random.uniform(0.55, 0.92), 3)
        detail = random.choice(TEXT_SAMPLES[emotion])
        trigger = ""
    elif source == "face":
        conf = round(random.uniform(0.55, 0.97), 3)
        detail = "Webcam scan · " + str(round(conf * 100)) + "% " + emotion.capitalize()
        trigger = ""
    else:  # voice
        conf = round(random.uniform(0.55, 0.85), 3)
        detail = "Voice tone · pitch " + str(random.randint(95, 320)) + " Hz · volume " + str(random.randint(8, 72)) + "%"
        trigger = ""
    corrected = ""
    if random.random() < 0.08:
        others = [e for e in EMOTIONS if e != emotion]
        corrected = random.choice(others)
    v, a = VALENCE_AROUSAL[emotion]
    v = round(max(-1.0, min(1.0, v + random.uniform(-0.08, 0.08))), 2)
    a = round(max(-1.0, min(1.0, a + random.uniform(-0.08, 0.08))), 2)
    return {
        "record_id": "rec_%05d" % idx,
        "user_id": user,
        "timestamp": ts.strftime("%Y-%m-%d %H:%M:%S"),
        "date": ts.strftime("%Y-%m-%d"),
        "time": ts.strftime("%H:%M:%S"),
        "source": source,
        "emotion": emotion,
        "confidence": conf,
        "sentiment": SENTIMENT[emotion],
        "trigger": trigger,
        "detail": detail,
        "corrected_emotion": corrected,
        "valence": v,
        "arousal": a,
    }


def main():
    records = []
    idx = 1
    for user in USERS:
        for days_ago in range(60, -1, -1):
            if random.random() < 0.28:
                continue  # no records this day for this user
            day = NOW - timedelta(days=days_ago)
            n = random.choices([1, 2, 3, 4], weights=[0.5, 0.3, 0.15, 0.05])[0]
            for _ in range(n):
                hour = random.choices(
                    [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
                    weights=[1, 2, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1],
                )[0]
                ts = day.replace(hour=hour, minute=random.randint(0, 59), second=random.randint(0, 59))
                if ts > NOW:
                    ts = NOW - timedelta(minutes=random.randint(10, 500))
                records.append(make_record(idx, user, ts, pick_emotion(), pick_source()))
                idx += 1
    records.sort(key=lambda r: (r["timestamp"], r["user_id"]))

    rec_fields = ["record_id", "user_id", "timestamp", "date", "time", "source", "emotion",
                  "confidence", "sentiment", "trigger", "detail", "corrected_emotion", "valence", "arousal"]
    with open(os.path.join(HERE, "emotion_records.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=rec_fields)
        w.writeheader()
        w.writerows(records)
    with open(os.path.join(HERE, "emotion_records.json"), "w", encoding="utf-8") as f:
        json.dump(records, f, indent=2, ensure_ascii=False)

    text_rows = []
    for emotion, sentences in TEXT_SAMPLES.items():
        for s in sentences:
            text_rows.append({"text": s, "emotion": emotion, "sentiment": SENTIMENT[emotion]})
    with open(os.path.join(HERE, "text_emotion_dataset.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["text", "emotion", "sentiment"])
        w.writeheader()
        w.writerows(text_rows)

    # summary
    from collections import Counter
    print("emotion_records:", len(records))
    print("by emotion:", dict(Counter(r["emotion"] for r in records)))
    print("by source:", dict(Counter(r["source"] for r in records)))
    print("by user:", dict(Counter(r["user_id"] for r in records)))
    print("text dataset rows:", len(text_rows))
    print("date range:", records[0]["timestamp"], "->", records[-1]["timestamp"])


if __name__ == "__main__":
    main()
