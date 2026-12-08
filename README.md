# MIMO – Intelligent AI Voice Alarm & Personal Reminder Companion

MIMO is a personalized AI voice alarm and reminder companion powered by **Mimi**, an interactive 10-expression animated SVG character with synchronized Web Audio sound effects, multilingual speech synthesis, intelligent alarm & 3-snooze enforcement, reminders, sleep soundscapes, live weather (Open-Meteo), Supabase backend sync, and native Android Capacitor plugin support.

## Features Implemented
- **Exact Figma UI Fidelity**: Splash, Welcome, Login, Sign Up, Email Verification, 3-step Onboarding (Searchable Language, Name & Personality, Morning Energy/Voice Preview, Wake-up Time, Permissions), Home Dashboard, My Alarms (+ Skip Tomorrow / Duplicate / Delete confirmation), Alarm Ringing, Snooze Active (Max 3 Snoozes + Strict mode), Morning Check-in, Sleep Setup & Soundscape Player, Mimi Voice Assistant, My Reminders (Today / Upcoming + Add/Edit/Delete), and My Profile & Settings.
- **Mimi Character Engine (`src/components/MimiCharacter.tsx`)**: All 9 original SVG expression variants (`idle`, `happy`, `sleepy`, `sleeping`, `waking_up`, `talking`, `excited`, `caring`, `concerned`) plus `strict` (10th state), pointer-tracking eyes, breathing, blinking, bounce, floating Zzz/hearts, and Web Audio SFX (`src/services/soundEngine.ts`).
- **3-Snooze Limit & Immediate Dismiss**: Enforces max 3 snoozes (`5 min` / `10 min`), persists snooze count, switches Mimi to `strict` after 3 snoozes, blocks a 4th snooze, and stops all speech + audio immediately on "I'm awake".
- **Global Multilingual Support**: 22+ languages with searchable picker, separate UI language and spoken language, device voice availability checks, and honest fallback guidance when an OS voice pack is missing.
- **Supabase Backend (`supabase/`)**: Full PostgreSQL schema + RLS policies (`supabase/migrations/202612010001_mimo_schema.sql`) and Edge Functions (`mimi-assistant`, `weather-proxy`). Works local-first offline without keys.
- **Capacitor Android Native Plugin (`android-native/`)**: `MimoAlarmPlugin.kt`, `MimoAlarmReceiver.kt`, `MimoBootReceiver.kt`, and `AndroidManifest.xml` for `AlarmManager`, `BOOT_COMPLETED` / `TIMEZONE_CHANGED` rescheduling, full-screen notifications, and native `TextToSpeech`.

## Setup

```bash
npm install
cp .env.example .env   # Optional: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm test
npm run dev
```

## Capacitor Android Integration
1. Run `npm run build`
2. Run `npx cap add android`
3. Copy `android-native/*.kt` into `android/app/src/main/java/com/mimo/companion/` and merge `android-native/AndroidManifest.xml` permissions/receivers.
4. Register `MimoAlarmPlugin` in `MainActivity.java`/`MainActivity.kt` and run `npx cap sync android`.
