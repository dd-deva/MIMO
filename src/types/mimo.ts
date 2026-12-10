export type MimiExpression =
  | 'idle'
  | 'happy'
  | 'sleepy'
  | 'sleeping'
  | 'waking_up'
  | 'talking'
  | 'excited'
  | 'caring'
  | 'concerned'
  | 'strict';

export type PersonalityType = 'friendly' | 'motivational' | 'strict' | 'calm' | 'caring';

export type VoiceTone = 'soft' | 'natural' | 'energetic' | 'firm';

export type EnergyLevel = 'low' | 'medium' | 'high';

export type VoiceStyle = 'gentle' | 'cheerful' | 'motivational' | 'soft_calm';

export type SleepSoundscape = 'rain' | 'soft_music' | 'ocean';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ReminderCategory = 'personal_care' | 'study' | 'work' | 'health' | 'other';

export type ReminderRepeat = 'never' | 'daily' | 'weekly';

export type ScreenRoute =
  | 'splash'
  | 'welcome'
  | 'login'
  | 'signup'
  | 'forgot_password'
  | 'forgot_password_sent'
  | 'reset_password'
  | 'onboarding_language'
  | 'onboarding_profile'
  | 'onboarding_voice'
  | 'onboarding_alarm'
  | 'onboarding_permissions'
  | 'home'
  | 'alarms'
  | 'alarm_form'
  | 'alarm_ringing'
  | 'snooze_active'
  | 'morning_checkin'
  | 'sleep_setup'
  | 'sleep_playing'
  | 'voice_assistant'
  | 'reminders'
  | 'reminder_form'
  | 'profile'
  | 'streak_details'
  | 'voice_settings'
  | 'language_settings'
  | 'permissions_settings';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  streakDays: number;
  lastCheckinDate: string | null;
  todayFocus: string;
  todayFocusCompleted: number;
  todayFocusTotal: number;
}

export interface UserPreferences {
  uiLanguage: string;
  spokenLanguage: string;
  defaultSnoozeMinutes: 5 | 10;
  onboardingCompleted: boolean;
  sleepSoundscape: SleepSoundscape;
  bedtimeReminderEnabled: boolean;
  bedtimeReminderTime: string;
}

export interface VoicePreferences {
  personality: PersonalityType;
  voiceTone: VoiceTone;
  energy: EnergyLevel;
  voiceStyle: VoiceStyle;
  voiceName: string;
}

export interface NotificationSettings {
  notificationsEnabled: boolean;
  alarmAccessEnabled: boolean;
  locationEnabled: boolean;
  microphoneEnabled: boolean;
  soundEnabled: boolean;
  volume: number; // 0..100
}

export interface Alarm {
  id: string;
  hour: number; // 0..23
  minute: number; // 0..59
  alarmDate?: string | null; // YYYY-MM-DD, one-time first ring date
  label: string;
  repeatDays: number[]; // 1=Mon .. 7=Sun
  enabled: boolean;
  voiceStyle: VoiceStyle;
  skipNextDate: string | null;
  snoozeCount: number; // 0..3
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  category: ReminderCategory;
  repeatRule: ReminderRepeat;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WeatherState {
  status: 'idle' | 'loading' | 'ready' | 'permission_denied' | 'unavailable' | 'error';
  temperatureC?: number;
  summary?: string;
  conditionCode?: number;
  rainAt?: string;
  locationLabel?: string;
  errorMessage?: string;
}

export interface ActiveAlarmSession {
  alarmId: string;
  snoozeCount: number;
  snoozeMinutes: 5 | 10;
  snoozeEndAt: number | null;
  isLimitReached: boolean;
  spokenMessage: string;
  greetingHour?: number;
  sessionGreeting?: string;
}
