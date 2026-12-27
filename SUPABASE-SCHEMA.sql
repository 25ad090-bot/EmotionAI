-- EMOTIONAI — Supabase (PostgreSQL) schema design
-- The current mini-project build runs fully client-side (localStorage mirrors these
-- tables one-to-one: per-user keys, same field names). To move to Supabase, create a
-- project, run this SQL in the SQL editor, then point the data layer at supabase-js
-- with Row Level Security enforcing user_id = auth.uid() on every table.

create extension if not exists pgcrypto;

-- 1. profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. emotion_entries (manual check-ins + unified records)
create table if not exists public.emotion_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  emotion text not null check (emotion in ('happy','sad','angry','fear','surprise','neutral','disgust')),
  source text not null check (source in ('manual','face','text','voice','sample')),
  confidence numeric(4,3) check (confidence >= 0 and confidence <= 1),
  scores jsonb not null default '{}'::jsonb,
  detail text default '',
  note text default '',
  trigger text default '',
  corrected_emotion text check (corrected_emotion is null or corrected_emotion in ('happy','sad','angry','fear','surprise','neutral','disgust')),
  created_at timestamptz not null default now()
);
create index if not exists idx_emotion_entries_user_time on public.emotion_entries (user_id, created_at desc);
create index if not exists idx_emotion_entries_user_emotion on public.emotion_entries (user_id, emotion);

-- 3. mood_journals
create table if not exists public.mood_journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mood text not null check (mood in ('happy','sad','angry','fear','surprise','neutral','disgust')),
  note text not null,
  is_private boolean not null default true,
  entry_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_mood_journals_user_time on public.mood_journals (user_id, entry_at desc);

-- 4. emotion_analysis (one row per AI analysis, linked to the saved entry when kept)
create table if not exists public.emotion_analysis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid references public.emotion_entries (id) on delete set null,
  method text not null check (method in ('face','text','voice')),
  predicted_emotion text not null,
  confidence numeric(4,3),
  scores jsonb not null default '{}'::jsonb,
  raw_text text, -- only stored when the user opts in
  created_at timestamptz not null default now()
);
create index if not exists idx_emotion_analysis_user_time on public.emotion_analysis (user_id, created_at desc);

-- 5. emotion_triggers (user-reported situations, normalised)
create table if not exists public.emotion_triggers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid references public.emotion_entries (id) on delete cascade,
  trigger_name text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_emotion_triggers_user_name on public.emotion_triggers (user_id, trigger_name);

-- 6. wellness_activities (definitions are in app code; this stores per-user toggles/goals)
create table if not exists public.wellness_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_type text not null check (activity_type in ('breathing','meditation','calm','relaxation','focus','gratitude')),
  created_at timestamptz not null default now()
);
create index if not exists idx_wellness_activities_user_time on public.wellness_activities (user_id, created_at desc);

-- 7. activity_completions
create table if not exists public.activity_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  activity_type text not null,
  minutes numeric(6,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_completions_user_time on public.activity_completions (user_id, created_at desc);

-- 8. achievements (unlocked badge instances)
create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  badge_key text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, badge_key)
);

-- 9. user_settings
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'dark',
  notif_daily boolean not null default true,
  notif_weekly boolean not null default true,
  notif_streak boolean not null default true,
  notif_journal boolean not null default true,
  notif_wellbeing boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 10. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user_time on public.notifications (user_id, created_at desc);

-- Row Level Security: every user can only access their own rows
alter table public.profiles enable row level security;
alter table public.emotion_entries enable row level security;
alter table public.mood_journals enable row level security;
alter table public.emotion_analysis enable row level security;
alter table public.emotion_triggers enable row level security;
alter table public.wellness_activities enable row level security;
alter table public.activity_completions enable row level security;
alter table public.achievements enable row level security;
alter table public.user_settings enable row level security;
alter table public.notifications enable row level security;

create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "own emotion entries" on public.emotion_entries for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own journals" on public.mood_journals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own analysis" on public.emotion_analysis for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own triggers" on public.emotion_triggers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own wellness activities" on public.wellness_activities for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own completions" on public.activity_completions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own achievements" on public.achievements for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own settings" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own notifications" on public.notifications for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
