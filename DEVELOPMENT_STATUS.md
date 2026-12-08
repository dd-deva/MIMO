# MIMO Development Status

**Last Updated:** 2026-12-01  
**Target Stack:** React + Vite + TypeScript + Capacitor 6 Android + Supabase + Web Audio / Speech APIs  

## Phase Tracker
- [x] Phase 1: Critical fixes (test assertion, 650ms alarm speech timeout cancellation, auth hydration, UUID integrity)
- [x] Phase 2A: Async `speechSynthesis.onvoiceschanged` voice loading + daily/weekly reminder recurrence
- [x] Phase 2B: Supabase authentication, offline sync queue, workspace merge, expired-session recovery
- [x] Phase 3: Android native integration (`MimoAlarmPlugin.kt`, `MimoAlarmReceiver.kt`, `MimoBootReceiver.kt`, `MainActivity.java`, `AndroidManifest.xml`, Gradle Kotlin, `@capacitor/local-notifications` reminder bridge)
- [x] Phase 4: Final test suite, TypeScript/Vite build, `npx cap sync android`, and Android Studio APK preparation

## Known Limitations
- **Android APK Compilation Environment:** JDK (`JAVA_HOME`) and Android SDK (`ANDROID_HOME` / Android Studio) are not installed on this Windows machine, so compiling a signed/debug `.apk` requires opening `android/` in Android Studio (or installing JDK 17 + Android SDK build-tools 34) and running `./gradlew assembleDebug`.
- **Background Alarm Verification:** Native Android `AlarmManager.setAlarmClock`, `BOOT_COMPLETED` recovery, and lock-screen notifications are implemented in Kotlin, and require real Android device/emulator testing to verify OEM battery optimization behavior.
- **Supabase Remote Sync:** Requires `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` and applying `supabase/migrations/202612010001_mimo_schema.sql`; local-first offline storage works immediately without keys.
