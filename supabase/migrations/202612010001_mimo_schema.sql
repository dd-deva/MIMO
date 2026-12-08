-- MIMO Intelligent AI Voice Alarm & Personal Reminder Companion
-- Supabase PostgreSQL Schema & Row Level Security Migration

create extension if not exists "pgcrypto";

-- Shared updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Friend',
  email text not null,
  streak_days integer not null default 0 check (streak_days >= 0),
  last_checkin_date date,
  today_focus text not null default 'Complete my important tasks',
  today_focus_completed integer not null default 0 check (today_focus_completed >= 0),
  today_focus_total integer not null default 3 check (today_focus_total >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. User Preferences
create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  ui_language text not null default 'en',
  spoken_language text not null default 'en-US',
  default_snooze_minutes integer not null default 5 check (default_snooze_minutes in (5, 10)),
  onboarding_completed boolean not null default false,
  sleep_soundscape text not null default 'rain' check (sleep_soundscape in ('rain', 'soft_music', 'ocean')),
  bedtime_reminder_enabled boolean not null default true,
  bedtime_reminder_time text not null default '22:30',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 3. Voice Preferences
create table if not exists public.voice_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  personality text not null default 'friendly' check (personality in ('friendly', 'motivational', 'strict', 'calm', 'caring')),
  voice_tone text not null default 'soft' check (voice_tone in ('soft', 'natural', 'energetic', 'firm')),
  energy text not null default 'medium' check (energy in ('low', 'medium', 'high')),
  voice_style text not null default 'gentle' check (voice_style in ('gentle', 'cheerful', 'motivational', 'soft_calm')),
  voice_name text not null default 'auto',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 4. Alarms
create table if not exists public.alarms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  hour integer not null check (hour >= 0 and hour <= 23),
  minute integer not null check (minute >= 0 and minute <= 59),
  label text not null default 'Morning Routine',
  repeat_days integer[] not null default '{1,2,3,4,5}',
  enabled boolean not null default true,
  voice_style text not null default 'gentle' check (voice_style in ('gentle', 'cheerful', 'motivational', 'soft_calm')),
  skip_next_date date,
  snooze_count integer not null default 0 check (snooze_count >= 0 and snooze_count <= 3),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 5. Reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  description text not null default '',
  due_date date not null,
  due_time text not null,
  category text not null default 'personal_care' check (category in ('personal_care', 'study', 'work', 'health', 'other')),
  repeat_rule text not null default 'never' check (repeat_rule in ('never', 'daily', 'weekly')),
  completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 6. Notification Settings
create table if not exists public.notification_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  notifications_enabled boolean not null default true,
  alarm_access_enabled boolean not null default true,
  location_enabled boolean not null default false,
  microphone_enabled boolean not null default false,
  sound_enabled boolean not null default true,
  volume integer not null default 75 check (volume >= 0 and volume <= 100),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Indexes
create index if not exists idx_alarms_user_enabled on public.alarms(user_id, enabled);
create index if not exists idx_reminders_user_due on public.reminders(user_id, due_date, completed);
create index if not exists idx_user_prefs_user on public.user_preferences(user_id);
create index if not exists idx_voice_prefs_user on public.voice_preferences(user_id);
create index if not exists idx_notif_settings_user on public.notification_settings(user_id);

-- Updated_at triggers
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at before update on public.user_preferences for each row execute function public.set_updated_at();

drop trigger if exists trg_voice_preferences_updated_at on public.voice_preferences;
create trigger trg_voice_preferences_updated_at before update on public.voice_preferences for each row execute function public.set_updated_at();

drop trigger if exists trg_alarms_updated_at on public.alarms;
create trigger trg_alarms_updated_at before update on public.alarms for each row execute function public.set_updated_at();

drop trigger if exists trg_reminders_updated_at on public.reminders;
create trigger trg_reminders_updated_at before update on public.reminders for each row execute function public.set_updated_at();

drop trigger if exists trg_notification_settings_updated_at on public.notification_settings;
create trigger trg_notification_settings_updated_at before update on public.notification_settings for each row execute function public.set_updated_at();

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.voice_preferences enable row level security;
alter table public.alarms enable row level security;
alter table public.reminders enable row level security;
alter table public.notification_settings enable row level security;

-- RLS Policies (user-owned records only)
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create policy "user_preferences_own" on public.user_preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "voice_preferences_own" on public.voice_preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "alarms_own" on public.alarms for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "reminders_own" on public.reminders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "notification_settings_own" on public.notification_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auto-provision profile and default settings on auth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), coalesce(new.email, ''))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.voice_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.notification_settings (user_id) values (new.id) on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
