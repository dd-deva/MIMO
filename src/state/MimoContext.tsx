import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  buildPersonalizedWakeMessage,
  buildReminderAnnouncement,
  getLocalizedGreeting,
} from '../i18n/languages';
import { getDeviceVoices } from '../services/voiceEngine';
import { subscribeAndroidAuthDeepLink } from '../services/voiceBridge';
import {
  cancelDeviceAlarm,
  canSnooze,
  dismissDeviceAlarm,
  formatLocalYmd,
  getPendingNativeAlarmLaunch,
  getPendingNativeReminderActions,
  performSnooze,
  requestAndroidAlarmPermissions,
  subscribeNativeAlarmTriggered,
  subscribeNativeReminderActions,
  syncAlarmWithDeviceScheduler,
  syncAllAlarmsWithDeviceScheduler,
  syncSnoozeWithDeviceScheduler,
  type NativeAlarmScheduleMeta,
  type NativeReminderActionPayload,
} from '../services/alarmEngine';
import { addDaysToIsoDate, applyReminderCompletion } from '../services/reminderEngine';
import {
  cancelReminderNotification,
  syncAllReminderNotifications,
  syncBedtimeNotification,
  syncReminderNotification,
  type ReminderScheduleResult,
} from '../services/reminderNotificationBridge';
import { soundEngine } from '../services/soundEngine';
import {
  canSyncUserUuid,
  clearPendingSyncQueueForUser,
  deleteAlarmFromSupabase,
  deleteReminderFromSupabase,
  fetchUserWorkspace,
  flushPendingSyncQueue,
  isNetworkError,
  isSupabaseConfigured,
  supabase,
  syncNotifSettingsToSupabase,
  syncProfileToSupabase,
  syncUserPrefsToSupabase,
  syncVoicePrefsToSupabase,
  upsertAlarmToSupabase,
  upsertReminderToSupabase,
  type SyncMutationResult,
  type WorkspacePayload,
} from '../services/supabaseClient';
import { computeSpeechParams, speakText, stopSpeaking } from '../services/voiceEngine';
import { fetchLiveWeather } from '../services/weatherService';
import { generateUuid, LOCAL_PROFILE_UUID, normalizeToUuid } from '../utils/uuid';
import type {
  ActiveAlarmSession,
  Alarm,
  MimiExpression,
  NotificationSettings,
  Reminder,
  ScreenRoute,
  SleepSoundscape,
  UserPreferences,
  UserProfile,
  VoicePreferences,
  WeatherState,
  ThemePreference,
} from '../types/mimo';

const STORAGE_KEY = 'mimo_app_state_v1';
const THEME_STORAGE_KEY = 'mimo_theme_preference_v1';

interface PersistedState {
  isAuthenticated: boolean;
  profile: UserProfile;
  userPrefs: UserPreferences;
  voicePrefs: VoicePreferences;
  notifSettings: NotificationSettings;
  alarms: Alarm[];
  reminders: Reminder[];
}

function todayIso(): string {
  return formatLocalYmd(new Date());
}

const DEFAULT_ALARM_IDS = new Set([
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
]);
const DEFAULT_REMINDER_IDS = new Set([
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
]);

function defaultState(): PersistedState {
  const now = new Date().toISOString();
  const today = todayIso();
  return {
    isAuthenticated: false,
    profile: {
      id: LOCAL_PROFILE_UUID,
      name: 'Maya',
      email: 'maya@email.com',
      streakDays: 0,
      lastCheckinDate: null,
      todayFocus: 'Complete my important tasks',
      todayFocusCompleted: 0,
      todayFocusTotal: 0,
    },
    userPrefs: {
      uiLanguage: 'en',
      spokenLanguage: 'en-US',
      defaultSnoozeMinutes: 5,
      onboardingCompleted: false,
      sleepSoundscape: 'rain',
      bedtimeReminderEnabled: true,
      bedtimeReminderTime: '22:30',
    },
    voicePrefs: {
      personality: 'friendly',
      voiceTone: 'soft',
      energy: 'medium',
      voiceStyle: 'gentle',
      voiceName: 'auto',
    },
    notifSettings: {
      notificationsEnabled: true,
      alarmAccessEnabled: true,
      locationEnabled: false,
      microphoneEnabled: false,
      soundEnabled: true,
      volume: 75,
    },
    alarms: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        hour: 6,
        minute: 30,
        label: 'Morning Routine',
        repeatDays: [1, 2, 3, 4, 5],
        enabled: true,
        voiceStyle: 'gentle',
        skipNextDate: null,
        snoozeCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: '20000000-0000-4000-8000-000000000001',
        title: 'Drink Water',
        description: 'Stay hydrated with a full glass of water.',
        dueDate: today,
        dueTime: '08:00',
        category: 'personal_care',
        repeatRule: 'daily',
        completed: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '20000000-0000-4000-8000-000000000002',
        title: 'Study',
        description: 'Focused learning session.',
        dueDate: today,
        dueTime: '10:30',
        category: 'study',
        repeatRule: 'never',
        completed: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: '20000000-0000-4000-8000-000000000003',
        title: 'Exercise',
        description: '30-minute stretch and movement.',
        dueDate: today,
        dueTime: '18:00',
        category: 'health',
        repeatRule: 'daily',
        completed: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const def = defaultState();
    const rawProfile = { ...def.profile, ...(parsed.profile ?? {}) };
    const rawAlarms = Array.isArray(parsed.alarms) ? parsed.alarms : def.alarms;
    const rawReminders = Array.isArray(parsed.reminders) ? parsed.reminders : def.reminders;

    return {
      ...def,
      ...parsed,
      profile: {
        ...rawProfile,
        id: normalizeToUuid(rawProfile.id),
      },
      userPrefs: { ...def.userPrefs, ...(parsed.userPrefs ?? {})},
      voicePrefs: { ...def.voicePrefs, ...(parsed.voicePrefs ?? {}) },
      notifSettings: { ...def.notifSettings, ...(parsed.notifSettings ?? {}) },
      alarms: rawAlarms.map((a) => ({ ...a, id: normalizeToUuid(a.id) })),
      reminders: rawReminders.map((r) => ({ ...r, id: normalizeToUuid(r.id) })),
    };
  } catch {
    return defaultState();
  }
}

export type HydratedWorkspace = WorkspacePayload | null;

export function mergeHydratedWorkspace(
  prev: PersistedState,
  user: { id: string; email?: string | null },
  ws: HydratedWorkspace
): PersistedState {
  const isLocalProfile = prev.profile.id === LOCAL_PROFILE_UUID || prev.profile.id === 'local-user';
  const isSameAccount = prev.profile.id === user.id;

  const mergeRecords = <T extends { id: string }>(
    localList: T[],
    remoteList: T[] | undefined,
    defaultSeedIds: Set<string>
  ): T[] => {
    const remote = remoteList ?? [];
    if (remote.length > 0) {
      if (!isSameAccount && !isLocalProfile) {
        return remote;
      }
      const remoteIds = new Set(remote.map((item) => item.id));
      const localExtras = localList.filter((item) => {
        if (remoteIds.has(item.id)) return false;
        if (isLocalProfile && defaultSeedIds.has(item.id)) return false;
        return true;
      });
      return [...remote, ...localExtras];
    }
    return isSameAccount || isLocalProfile ? localList : [];
  };

  return {
    ...prev,
    isAuthenticated: true,
    profile: ws?.profile ?? {
      ...prev.profile,
      id: user.id,
      email: user.email ?? prev.profile.email,
    },
    userPrefs: { ...(ws?.userPrefs ?? prev.userPrefs), uiLanguage: 'en' },
    voicePrefs: ws?.voicePrefs ?? prev.voicePrefs,
    notifSettings: ws?.notifSettings ?? prev.notifSettings,
    alarms: mergeRecords(prev.alarms, ws?.alarms, DEFAULT_ALARM_IDS),
    reminders: mergeRecords(prev.reminders, ws?.reminders, DEFAULT_REMINDER_IDS),
  };
}

interface MimoContextValue {
  route: ScreenRoute;
  navigate: (r: ScreenRoute) => void;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  splashProgress: number;
  splashMessage: string;
  recoveryEmail: string;
  setRecoveryEmail: (email: string) => void;
  isOnline: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline' | 'session_expired' | 'error';
  authNotice: string | null;
  dismissAuthNotice: () => void;
  voiceNotice: string | null;
  dismissVoiceNotice: () => void;
  state: PersistedState;
  mimiExpression: MimiExpression;
  setMimiExpression: (e: MimiExpression, playSfx?: boolean) => void;
  isSpeaking: boolean;
  speechCompletedCount: number;
  speakAsMimi: (text: string, afterExpr?: MimiExpression, langOverride?: string, alarmAudio?: boolean) => Promise<void>;
  stopMimiSpeechAndSound: () => void;
  weather: WeatherState;
  refreshWeather: (enabledOverride?: boolean) => Promise<void>;
  editingAlarmId: string | null;
  setEditingAlarmId: (id: string | null) => void;
  editingReminderId: string | null;
  setEditingReminderId: (id: string | null) => void;
  activeAlarm: ActiveAlarmSession | null;
  dueReminderBanner: Reminder | null;
  dismissDueReminderBanner: () => void;
  // Auth
  loginWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  signupWithEmail: (name: string, email: string, password: string) => Promise<{ error?: string }>;
  loginWithGoogle: () => Promise<{ error?: string }>;
  logout: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<{ error?: string; sent?: boolean }>;
  updateAccountPassword: (newPassword: string, options?: { signOutAfter?: boolean }) => Promise<{ error?: string }>;
  // Updates
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateUserPrefs: (patch: Partial<UserPreferences>) => void;
  updateVoicePrefs: (patch: Partial<VoicePreferences>) => void;
  updateNotifSettings: (patch: Partial<NotificationSettings>) => void;
  // Alarms
  saveAlarm: (alarmInput: Omit<Alarm, 'id' | 'createdAt' | 'updatedAt' | 'snoozeCount' | 'skipNextDate'>, existingId?: string | null) => Alarm;
  toggleAlarm: (id: string) => void;
  duplicateAlarm: (id: string) => void;
  skipAlarmTomorrow: (id: string) => void;
  deleteAlarm: (id: string) => void;
  triggerAlarmRing: (alarmId: string, overrideSnoozeLimit?: boolean) => void;
  snoozeActiveAlarm: (minutes?: 5 | 10) => { allowed: boolean; message?: string };
  dismissActiveAlarm: (openCheckin?: boolean) => void;
  // Reminders
  saveReminder: (input: Omit<Reminder, 'id' | 'createdAt' | 'updatedAt' | 'completed' | 'completedAt'>, existingId?: string | null) => Reminder;
  saveReminderAndNotify: (input: Omit<Reminder, 'id' | 'createdAt' | 'updatedAt' | 'completed' | 'completedAt'>, existingId?: string | null) => Promise<{ reminder: Reminder; scheduleResult: ReminderScheduleResult }>;
  toggleReminderComplete: (id: string) => void;
  postponeReminder: (id: string, minutes?: number) => void;
  deleteReminder: (id: string) => void;
  // Sleep
  sleepTimerRunning: boolean;
  sleepRemainingSec: number;
  startSleepSession: (soundscape?: SleepSoundscape) => void;
  toggleSleepPlayback: () => void;
  stopSleepSession: () => void;
  // Checkin
  submitMorningCheckin: (mood: 'great' | 'okay' | 'not_really') => void;
}

const MimoContext = createContext<MimoContextValue | null>(null);

export const MimoProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [route, setRoute] = useState<ScreenRoute>('splash');
  const [theme, setTheme] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' || saved === 'dark' ? saved : 'system';
    } catch {
      return 'system';
    }
  });
  const [splashProgress, setSplashProgress] = useState<number>(22);
  const [splashMessage, setSplashMessage] = useState<string>('Waking up Mimi...');
  const [recoveryEmail, setRecoveryEmail] = useState<string>('');
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline' | 'session_expired' | 'error'>('idle');
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [mimiExpression, setMimiExpressionState] = useState<MimiExpression>('happy');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechCompletedCount, setSpeechCompletedCount] = useState(0);
  const [weather, setWeather] = useState<WeatherState>({ status: 'idle' });
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmSession | null>(null);
  const [dueReminderBanner, setDueReminderBanner] = useState<Reminder | null>(null);
  const [sleepTimerRunning, setSleepTimerRunning] = useState(false);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(30 * 60);

  const triggeredMinuteKeys = useRef<Set<string>>(new Set());
  const alarmSpeechTimerRef = useRef<number | null>(null);
  const manualLogoutRef = useRef<boolean>(false);
  const pendingRecoveryRef = useRef<boolean>(false);
  const [initStepsDone, setInitStepsDone] = useState({ voices: false, session: !isSupabaseConfigured || !supabase, minDelay: false });
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;

  const handleSyncResult = useCallback((res: SyncMutationResult) => {
    if (res.authExpired) {
      setSyncStatus('session_expired');
      setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
      setState((prev) => ({ ...prev, isAuthenticated: false }));
      return;
    }
    if (res.queued) {
      setSyncStatus('offline');
      return;
    }
    if (!res.ok) {
      setSyncStatus('error');
      return;
    }
    setSyncStatus('synced');
  }, []);

  const hydrateFromRemoteUser = useCallback(
    async (user: { id: string; email?: string | null }, customName?: string): Promise<WorkspacePayload | null> => {
      setSyncStatus('syncing');
      const flushRes = await flushPendingSyncQueue(user.id);
      if (flushRes.authExpired) {
        setSyncStatus('session_expired');
        setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
        setState((prev) => ({ ...prev, isAuthenticated: false }));
        return null;
      }

      const wsRes = await fetchUserWorkspace(user.id);
      if (!wsRes.ok) {
        if (wsRes.authExpired) {
          setSyncStatus('session_expired');
          setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
          setState((prev) => ({ ...prev, isAuthenticated: false }));
        } else if (wsRes.networkError) {
          setSyncStatus('offline');
        } else {
          setSyncStatus('error');
        }
        return null;
      }

      const ws = wsRes.data;
      const prevSnapshot = stateRef.current;
      const merged = mergeHydratedWorkspace(prevSnapshot, user, ws);
      if (customName && !ws.profile?.name) {
        merged.profile = { ...merged.profile, name: customName };
      }

      setState(merged);
      setAuthNotice(null);
      setSyncStatus('synced');

      // Push local-only alarms/reminders created offline or before login so nothing is lost on cloud
      const remoteAlarmIds = new Set(ws.alarms.map((a) => a.id));
      const remoteRemIds = new Set(ws.reminders.map((r) => r.id));
      for (const alarm of merged.alarms) {
        if (!remoteAlarmIds.has(alarm.id)) {
          void upsertAlarmToSupabase(user.id, alarm).then(handleSyncResult);
        }
      }
      for (const rem of merged.reminders) {
        if (!remoteRemIds.has(rem.id)) {
          void upsertReminderToSupabase(user.id, rem).then(handleSyncResult);
        }
      }
      if (customName) {
        void syncProfileToSupabase(merged.profile).then(handleSyncResult);
      }

      return ws;
    },
    [handleSyncResult]
  );

  // Save state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Theme still applies for this session when storage is unavailable.
    }
  }, [theme]);

  // Configure SoundEngine
  useEffect(() => {
    soundEngine.configure(state.notifSettings.soundEnabled, state.notifSettings.volume);
  }, [state.notifSettings.soundEnabled, state.notifSettings.volume]);

  // Online/offline listeners + automatic pending queue flush on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      const cur = stateRef.current;
      if (cur.isAuthenticated && canSyncUserUuid(cur.profile.id)) {
        void hydrateFromRemoteUser({ id: cur.profile.id, email: cur.profile.email });
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [hydrateFromRemoteUser]);

  // Real initialization steps for Splash progress (voice list check + session + minimum brand delay)
  useEffect(() => {
    void getDeviceVoices();
    const voiceTimeoutId = window.setTimeout(() => {
      setInitStepsDone((prev) => (prev.voices ? prev : { ...prev, voices: true }));
    }, 450);
    const minDelayId = window.setTimeout(() => {
      setInitStepsDone((prev) => ({ ...prev, minDelay: true }));
    }, 850);

    return () => {
      window.clearTimeout(voiceTimeoutId);
      window.clearTimeout(minDelayId);
    };
  }, []);

  useEffect(() => {
    if (route !== 'splash') return;
    const completedCount =
      (initStepsDone.voices ? 1 : 0) +
      (initStepsDone.session ? 1 : 0) +
      (initStepsDone.minDelay ? 1 : 0);
    const pct = completedCount === 0 ? 25 : completedCount === 1 ? 52 : completedCount === 2 ? 78 : 100;
    setSplashProgress(pct);
    setSplashMessage(
      completedCount === 0
        ? 'Waking up Mimi...'
        : !initStepsDone.session
          ? 'Checking account session...'
          : !initStepsDone.voices
            ? 'Preparing voice engine...'
            : completedCount < 3
              ? 'Syncing reminders & alarms...'
              : 'Ready!'
    );

    if (initStepsDone.voices && initStepsDone.session && initStepsDone.minDelay) {
      if (pendingRecoveryRef.current) {
        setRoute('reset_password');
      } else if (stateRef.current.isAuthenticated) {
        setRoute('home');
      } else {
        setRoute('welcome');
      }
    }
  }, [route, initStepsDone]);

  // Max splash safety guard so slow offline cold starts always unlock within 1400ms
  useEffect(() => {
    if (route !== 'splash') return;
    const maxId = window.setTimeout(() => {
      if (pendingRecoveryRef.current) {
        setRoute('reset_password');
      } else if (stateRef.current.isAuthenticated) {
        setRoute('home');
      } else {
        setRoute('welcome');
      }
    }, 1250);
    return () => window.clearTimeout(maxId);
  }, [route]);

  // Handle OAuth & Password Recovery URL callbacks (web hash/query + Android deep links)
  const handleAuthCallbackUrl = useCallback(
    async (rawUrl: string) => {
      if (!isSupabaseConfigured || !supabase) return;
      try {
        const parsed = new URL(rawUrl);
        const searchParams = parsed.searchParams;
        const hashParams = new URLSearchParams(parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash);
        const type = searchParams.get('type') ?? hashParams.get('type');
        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash') ?? hashParams.get('token_hash');
        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        const authError = searchParams.get('error_description') ?? hashParams.get('error_description') ?? searchParams.get('error') ?? hashParams.get('error');

        if (authError) {
          setAuthNotice(authError.replace(/\+/g, ' '));
          setRoute(type === 'recovery' ? 'forgot_password' : 'login');
          return;
        }

        let hasSession = false;

        if (code) {
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setAuthNotice(error.message);
            setRoute(type === 'recovery' ? 'forgot_password' : 'login');
            return;
          }
          hasSession = Boolean(data.session);
          if (data.session?.user && type !== 'recovery') {
            await hydrateFromRemoteUser(data.session.user);
          }
        } else if (type === 'recovery' && tokenHash) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (error) {
            setAuthNotice(error.message);
            setRoute('forgot_password');
            return;
          }
          hasSession = Boolean(data.session);
        } else if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            setAuthNotice(error.message);
            setRoute(type === 'recovery' ? 'forgot_password' : 'login');
            return;
          }
          hasSession = Boolean(data.session);
          if (data.session?.user && type !== 'recovery') {
            await hydrateFromRemoteUser(data.session.user);
          }
        }

        if (type === 'recovery') {
          if (!hasSession) {
            pendingRecoveryRef.current = false;
            setAuthNotice('This password reset link is invalid or expired. Request a new reset link and try again.');
            setRoute('forgot_password');
            return;
          }
          pendingRecoveryRef.current = true;
          setRoute('reset_password');
        } else if (hasSession) {
          setAuthNotice(null);
          setRoute('home');
        }

        if (
          !Capacitor.isNativePlatform() &&
          typeof window !== 'undefined' &&
          (code || accessToken || tokenHash || type === 'recovery')
        ) {
          window.history.replaceState(null, '', window.location.pathname);
        }
      } catch (error) {
        pendingRecoveryRef.current = false;
        setAuthNotice(error instanceof Error ? error.message : 'Could not complete authentication. Please try again.');
        setRoute('login');
      }
    },
    [hydrateFromRemoteUser]
  );

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const href = window.location.href;
      if (href.includes('access_token=') || href.includes('code=') || href.includes('type=recovery')) {
        void handleAuthCallbackUrl(href);
      }
    }
    let unsubDeepLink: (() => void) | undefined;
    void subscribeAndroidAuthDeepLink((url) => {
      void handleAuthCallbackUrl(url);
    }).then((unsub) => {
      unsubDeepLink = unsub;
    });
    return () => {
      unsubDeepLink?.();
    };
  }, [handleAuthCallbackUrl]);

  // Supabase Auth session persistence & auth-state handling
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setInitStepsDone((prev) => ({ ...prev, session: true }));
      return;
    }

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (error) {
          if (isNetworkError(error)) {
            setSyncStatus('offline');
            return;
          }
          if (stateRef.current.isAuthenticated && canSyncUserUuid(stateRef.current.profile.id)) {
            setSyncStatus('session_expired');
            setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
            setState((prev) => ({ ...prev, isAuthenticated: false }));
          }
          return;
        }
        if (data.session?.user) {
          await hydrateFromRemoteUser(data.session.user);
        } else if (stateRef.current.isAuthenticated && canSyncUserUuid(stateRef.current.profile.id)) {
          setSyncStatus('session_expired');
          setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
          setState((prev) => ({ ...prev, isAuthenticated: false }));
        }
      })
      .catch(() => {
        setSyncStatus('offline');
      })
      .finally(() => {
        setInitStepsDone((prev) => ({ ...prev, session: true }));
      });

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        pendingRecoveryRef.current = true;
        setRoute('reset_password');
        return;
      }

      if (event === 'SIGNED_OUT') {
        if (manualLogoutRef.current) {
          manualLogoutRef.current = false;
          setSyncStatus('idle');
          return;
        }
        if (stateRef.current.isAuthenticated && canSyncUserUuid(stateRef.current.profile.id)) {
          setSyncStatus('session_expired');
          setAuthNotice('Your session expired. Sign in again to resume cloud sync—your local alarms and reminders are safe.');
          setState((prev) => ({ ...prev, isAuthenticated: false }));
        }
        return;
      }

      if (session?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED')) {
        await hydrateFromRemoteUser(session.user);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [hydrateFromRemoteUser]);

  const navigate = useCallback((r: ScreenRoute) => {
    setRoute(r);
  }, []);

  const setMimiExpression = useCallback((e: MimiExpression, playSfx = false) => {
    setMimiExpressionState(e);
    if (playSfx) {
      soundEngine.playExpressionSfx(e);
    }
  }, []);

  const stopMimiSpeechAndSound = useCallback(() => {
    if (alarmSpeechTimerRef.current !== null) {
      window.clearTimeout(alarmSpeechTimerRef.current);
      alarmSpeechTimerRef.current = null;
    }
    stopSpeaking();
    soundEngine.stopAll();
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      if (alarmSpeechTimerRef.current !== null) {
        window.clearTimeout(alarmSpeechTimerRef.current);
        alarmSpeechTimerRef.current = null;
      }
    };
  }, []);

  const buildNativeMeta = useCallback(
    (alarm: Alarm, s: PersistedState): NativeAlarmScheduleMeta => {
      const today = todayIso();
      const nextRem = s.reminders.find((r) => !r.completed && r.dueDate === today);
      const speechParams = computeSpeechParams(
        s.voicePrefs.personality,
        s.voicePrefs.voiceTone,
        s.voicePrefs.energy,
        s.notifSettings.volume
      );
      return {
        spokenLanguage: s.userPrefs.spokenLanguage,
        speechRate: speechParams.rate,
        speechPitch: speechParams.pitch,
        speechVolume: speechParams.volume,
        soundEnabled: s.notifSettings.soundEnabled,
        wakeMessage: buildPersonalizedWakeMessage({
          langCode: s.userPrefs.spokenLanguage,
          name: s.profile.name,
          personality: s.voicePrefs.personality,
          nextReminderTitle: nextRem?.title,
          alarmLabel: alarm.label,
          snoozeLimitReached: alarm.snoozeCount >= 3,
          hour: alarm.hour,
        }),
      };
    },
    []
  );

  // Sync alarms, reminders & bedtime notification with native Android schedulers
  useEffect(() => {
    void syncAllAlarmsWithDeviceScheduler(state.alarms, (alarm) => buildNativeMeta(alarm, state));
  }, [
    state.alarms,
    state.userPrefs.spokenLanguage,
    state.voicePrefs,
    state.profile.name,
    state.reminders,
    state.notifSettings.volume,
    state.notifSettings.soundEnabled,
    buildNativeMeta,
  ]);

  useEffect(() => {
    void syncAllReminderNotifications(state.reminders, state.notifSettings.notificationsEnabled);
  }, [state.reminders, state.notifSettings.notificationsEnabled]);

  useEffect(() => {
    void syncBedtimeNotification(
      state.userPrefs.bedtimeReminderEnabled,
      state.userPrefs.bedtimeReminderTime,
      state.notifSettings.notificationsEnabled
    );
  }, [
    state.userPrefs.bedtimeReminderEnabled,
    state.userPrefs.bedtimeReminderTime,
    state.notifSettings.notificationsEnabled,
  ]);

  const speakAsMimi = useCallback(
    async (text: string, afterExpr: MimiExpression = 'idle', langOverride?: string, alarmAudio = false) => {
      stopSpeaking();
      const volumePercent = state.notifSettings.soundEnabled ? state.notifSettings.volume : 0;
      let capturedError: string | null = null;
      const safeAfterExpr: MimiExpression = afterExpr === 'talking' ? 'idle' : afterExpr;
      const result = await speakText({
        text,
        bcp47Lang: langOverride ?? state.userPrefs.spokenLanguage,
        personality: state.voicePrefs.personality,
        tone: state.voicePrefs.voiceTone,
        energy: state.voicePrefs.energy,
        volumePercent,
        preferredVoiceName: state.voicePrefs.voiceName,
        alarmAudio,
        onStart: () => {
          setVoiceNotice(null);
          setMimiExpressionState('talking');
          setIsSpeaking(true);
        },
        onEnd: () => {
          setIsSpeaking(false);
          setMimiExpressionState(safeAfterExpr);
          setSpeechCompletedCount((c) => c + 1);
        },
        onError: (message) => {
          capturedError = message;
          console.warn('[MimiVoice] TTS error:', message);
          setVoiceNotice(null);
        },
      });
      if (result === 'unavailable' && volumePercent > 0) {
        if (!capturedError) {
          console.warn('[MimiVoice] TTS playback unavailable; keeping text response only.');
        }
        setVoiceNotice(null);
      }
    },
    [
      state.userPrefs.spokenLanguage,
      state.voicePrefs.personality,
      state.voicePrefs.voiceTone,
      state.voicePrefs.energy,
      state.voicePrefs.voiceName,
      state.notifSettings.soundEnabled,
      state.notifSettings.volume,
    ]
  );

  const refreshWeather = useCallback(async (enabledOverride?: boolean) => {
    const enabled = enabledOverride ?? state.notifSettings.locationEnabled;
    if (!enabled) {
      setWeather({
        status: 'permission_denied',
        errorMessage: 'Enable location permission to see local weather.',
      });
      return;
    }
    setWeather({ status: 'loading' });
    const result = await fetchLiveWeather(true);
    setWeather(result);
  }, [state.notifSettings.locationEnabled]);

  useEffect(() => {
    if (state.notifSettings.locationEnabled && route === 'home' && weather.status === 'idle') {
      void refreshWeather();
    }
  }, [state.notifSettings.locationEnabled, route, weather.status, refreshWeather]);

  // Trigger Alarm Ringing
  const triggerAlarmRing = useCallback(
    (alarmId: string, overrideSnoozeLimit = false) => {
      if (activeAlarm?.alarmId === alarmId && route === 'alarm_ringing') return;
      const alarm = state.alarms.find((a) => a.id === alarmId) ?? state.alarms[0];
      if (!alarm) return;

      const today = todayIso();
      const nextRem = state.reminders.find((r) => !r.completed && r.dueDate === today);
      const isLimit = overrideSnoozeLimit || alarm.snoozeCount >= 3;
      const greetingHour = new Date().getHours();
      const sessionGreeting = `${getLocalizedGreeting(state.userPrefs.uiLanguage, state.profile.name, greetingHour)}!`;

      const msg = buildPersonalizedWakeMessage({
        langCode: state.userPrefs.spokenLanguage,
        name: state.profile.name,
        personality: isLimit ? 'strict' : state.voicePrefs.personality,
        nextReminderTitle: nextRem?.title,
        alarmLabel: alarm.label,
        snoozeLimitReached: isLimit,
        hour: greetingHour,
      });

      setActiveAlarm({
        alarmId: alarm.id,
        snoozeCount: alarm.snoozeCount,
        snoozeMinutes: state.userPrefs.defaultSnoozeMinutes,
        snoozeEndAt: null,
        isLimitReached: isLimit,
        spokenMessage: msg,
        greetingHour,
        sessionGreeting,
      });

      setRoute('alarm_ringing');
      stopMimiSpeechAndSound();
      setSleepTimerRunning(false);
      setMimiExpressionState(isLimit ? 'strict' : 'waking_up');

      if (alarmSpeechTimerRef.current !== null) {
        window.clearTimeout(alarmSpeechTimerRef.current);
      }
      alarmSpeechTimerRef.current = window.setTimeout(() => {
        alarmSpeechTimerRef.current = null;
        void speakAsMimi(msg, isLimit ? 'strict' : 'waking_up', undefined, true);
      }, 650);
    },
    [
      activeAlarm,
      route,
      state.alarms,
      state.reminders,
      state.userPrefs,
      state.profile.name,
      state.voicePrefs.personality,
      speakAsMimi,
      stopMimiSpeechAndSound,
    ]
  );

  const snoozeActiveAlarm = useCallback(
    (minutes?: 5 | 10) => {
      if (!activeAlarm) return { allowed: false, message: 'No active alarm' };
      const mins = minutes ?? state.userPrefs.defaultSnoozeMinutes;

      if (!canSnooze(activeAlarm.snoozeCount)) {
        const strictMsg = buildPersonalizedWakeMessage({
          langCode: state.userPrefs.spokenLanguage,
          name: state.profile.name,
          personality: 'strict',
          snoozeLimitReached: true,
        });
        setActiveAlarm((prev) =>
          prev ? { ...prev, isLimitReached: true, spokenMessage: strictMsg } : prev
        );
        setMimiExpressionState('strict');
        soundEngine.playExpressionSfx('strict');
        void speakAsMimi(strictMsg, 'strict', undefined, true);
        return { allowed: false, message: 'Maximum 3 snoozes reached!' };
      }

      const result = performSnooze(activeAlarm.snoozeCount, mins);
      if (!result.allowed) {
        return { allowed: false, message: 'Maximum 3 snoozes reached!' };
      }

      stopMimiSpeechAndSound();

      setState((prev) => {
        const alarms = prev.alarms.map((a) =>
          a.id === activeAlarm.alarmId ? { ...a, snoozeCount: result.nextCount, updatedAt: new Date().toISOString() } : a
        );
        const updated = alarms.find((a) => a.id === activeAlarm.alarmId);
        if (updated && prev.isAuthenticated) void upsertAlarmToSupabase(prev.profile.id, updated);
        return { ...prev, alarms };
      });

      const snoozeMsg =
        result.nextCount >= 3
          ? 'Last snooze! In a few minutes there are no more snoozes.'
          : `Okay, ${mins} more minutes... I'll be back!`;

      setActiveAlarm({
        ...activeAlarm,
        snoozeCount: result.nextCount,
        snoozeMinutes: mins,
        snoozeEndAt: result.snoozeEndAt,
        isLimitReached: result.isLimitReached,
        spokenMessage: snoozeMsg,
      });

      setMimiExpressionState(result.nextCount >= 3 ? 'strict' : 'sleepy');
      soundEngine.playExpressionSfx(result.nextCount >= 3 ? 'strict' : 'sleepy');
      if (result.snoozeEndAt) {
        void syncSnoozeWithDeviceScheduler(activeAlarm.alarmId, result.nextCount, mins, result.snoozeEndAt);
      }
      setRoute('snooze_active');
      void speakAsMimi(snoozeMsg, result.nextCount >= 3 ? 'strict' : 'sleepy', undefined, true);
      return { allowed: true };
    },
    [activeAlarm, state.userPrefs.defaultSnoozeMinutes, state.userPrefs.spokenLanguage, state.profile.name, speakAsMimi, stopMimiSpeechAndSound]
  );

  const dismissActiveAlarm = useCallback(
    (openCheckin = true) => {
      stopMimiSpeechAndSound();
      if (activeAlarm) {
        void dismissDeviceAlarm(activeAlarm.alarmId);
        setState((prev) => {
          const alarms = prev.alarms.map((a) => {
            if (a.id !== activeAlarm.alarmId) return a;
            const isOneTime = a.repeatDays.length === 0;
            const next: Alarm = {
              ...a,
              snoozeCount: 0,
              skipNextDate: null,
              enabled: isOneTime ? false : a.enabled,
              updatedAt: new Date().toISOString(),
            };
            if (prev.isAuthenticated) void upsertAlarmToSupabase(prev.profile.id, next);
            void syncAlarmWithDeviceScheduler(next, buildNativeMeta(next, prev));
            return next;
          });
          return { ...prev, alarms };
        });
      }
      setActiveAlarm(null);
      setMimiExpressionState('happy');
      soundEngine.playExpressionSfx('happy');
      setRoute(openCheckin ? 'morning_checkin' : 'home');
    },
    [activeAlarm, stopMimiSpeechAndSound, buildNativeMeta]
  );

  // Listen for native Android alarm launches / full-screen notification taps
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const handleNative = (payload: { alarmId: string; action: string; snoozeCount: number }) => {
      if (payload.action === 'ring') {
        triggerAlarmRing(payload.alarmId, payload.snoozeCount >= 3);
      }
    };

    void getPendingNativeAlarmLaunch().then((pending) => {
      if (pending) handleNative(pending);
    });
    void subscribeNativeAlarmTriggered(handleNative).then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, [triggerAlarmRing]);

  // Foreground Alarm + Due Reminder + Snooze Countdown loop (1s)
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;

      // Check active snooze countdown completion
      if (activeAlarm?.snoozeEndAt && Date.now() >= activeAlarm.snoozeEndAt) {
        const hitLimit = activeAlarm.snoozeCount >= 3;
        triggerAlarmRing(activeAlarm.alarmId, hitLimit);
        return;
      }

      // Check scheduled alarms in foreground (no narrow <3s gate so throttled tabs never miss a minute)
      if (state.isAuthenticated && !activeAlarm) {
        const jsDay = now.getDay();
        const isoDay = jsDay === 0 ? 7 : jsDay;
        const today = todayIso();

        for (const alarm of state.alarms) {
          if (!alarm.enabled) continue;
          if (alarm.skipNextDate === today) continue;
          if (alarm.repeatDays.length > 0 && !alarm.repeatDays.includes(isoDay)) continue;
          if (alarm.hour === now.getHours() && alarm.minute === now.getMinutes()) {
            const key = `alarm:${alarm.id}:${minuteKey}`;
            if (!triggeredMinuteKeys.current.has(key)) {
              triggeredMinuteKeys.current.add(key);
              triggerAlarmRing(alarm.id);
              return;
            }
          }
        }

        // Check due reminders
        const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        for (const rem of state.reminders) {
          if (rem.completed) continue;
          if (rem.dueDate === today && rem.dueTime === hhmm) {
            const rKey = `rem:${rem.id}:${minuteKey}`;
            if (!triggeredMinuteKeys.current.has(rKey)) {
              triggeredMinuteKeys.current.add(rKey);
              setDueReminderBanner(rem);
              soundEngine.playNotificationChime();
              const msg = buildReminderAnnouncement({
                langCode: state.userPrefs.spokenLanguage,
                personality: state.voicePrefs.personality,
                title: rem.title,
              });
              void speakAsMimi(msg, state.voicePrefs.personality === 'strict' ? 'strict' : 'caring');

              if (state.notifSettings.notificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
                new Notification(`MIMO Reminder: ${rem.title}`, { body: msg });
              }
            }
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    activeAlarm,
    state.isAuthenticated,
    state.alarms,
    state.reminders,
    state.userPrefs.spokenLanguage,
    state.voicePrefs.personality,
    state.notifSettings.notificationsEnabled,
    triggerAlarmRing,
    speakAsMimi,
  ]);

  // Sleep countdown timer
  useEffect(() => {
    if (!sleepTimerRunning) return;
    const id = window.setInterval(() => {
      setSleepRemainingSec((sec) => {
        if (sec <= 1) {
          soundEngine.stopSleepSoundscape();
          setSleepTimerRunning(false);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerRunning]);

  // Auth Actions
  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!email.trim() || !password.trim()) {
        return { error: 'Please enter both email and password.' };
      }
      if (!isSupabaseConfigured || !supabase) {
        return { error: 'Sign-in is unavailable because Supabase is not configured for this app.' };
      }
      try {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          if (isNetworkError(error)) {
            return { error: 'Network error while signing in. Check your connection and try again.' };
          }
          if (/invalid login credentials/i.test(error.message)) {
            return { error: 'Incorrect email or password. Double-check your credentials or tap Forgot Password?.' };
          }
          if (/email not confirmed/i.test(error.message)) {
            return { error: 'This account needs email confirmation. Check your inbox or Supabase email confirmation settings.' };
          }
          return { error: error.message };
        }
        const sessionUser = data.session?.user;
        if (!sessionUser) {
          return { error: 'Sign-in did not return an active session. Please try again.' };
        }
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          profile: {
            ...prev.profile,
            id: sessionUser.id,
            email: sessionUser.email ?? email.trim(),
          },
        }));
        await hydrateFromRemoteUser(sessionUser);
        setRoute('home');
        return {};
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? 'Unable to reach Supabase right now. Check your connection and try again.'
            : err instanceof Error
              ? err.message
              : 'Sign-in failed.',
        };
      }
    },
    [hydrateFromRemoteUser]
  );

  const signupWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      if (!name.trim() || !email.trim() || password.length < 6) {
        return { error: 'Enter your name, valid email, and a password of at least 6 characters.' };
      }
      if (!isSupabaseConfigured || !supabase) {
        return { error: 'Account creation is unavailable because Supabase is not configured for this app.' };
      }
      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() } },
        });
        if (error) {
          if (isNetworkError(error)) {
            return { error: 'Network error during signup. Please check your connection and try again.' };
          }
          return { error: error.message };
        }
        const sessionUser = data.session?.user;
        if (!sessionUser) {
          return {
            error:
              'Your account was created, but Supabase did not return an active session. Check the email confirmation settings in your Supabase Auth configuration.',
          };
        }
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          profile: {
            ...prev.profile,
            id: sessionUser.id,
            name: name.trim(),
            email: sessionUser.email ?? email.trim(),
          },
        }));
        await hydrateFromRemoteUser(sessionUser, name.trim());
        setRoute('home');
        return {};
      } catch (err) {
        return {
          error: isNetworkError(err)
            ? 'Unable to reach Supabase right now. Please try again when online.'
            : err instanceof Error
              ? err.message
              : 'Signup failed.',
        };
      }
    },
    [hydrateFromRemoteUser]
  );

  const loginWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return { error: 'Google sign-in is unavailable because Supabase is not configured for this app.' };
    }
    try {
      const isNative = Capacitor.isNativePlatform();
      const redirectTo = isNative
        ? 'com.mimo.companion://auth-callback'
        : window.location.origin;
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: isNative,
        },
      });
      if (error) return { error: error.message };
      if (isNative && data?.url) {
        const opened = window.open(data.url, '_system') ?? window.open(data.url, '_blank');
        if (!opened) {
          window.location.assign(data.url);
        }
      }
      return {};
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Google sign-in failed.' };
    }
  }, []);

  const logout = useCallback(async () => {
    stopMimiSpeechAndSound();
    manualLogoutRef.current = true;
    const currentUserId = stateRef.current.profile.id;
    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Proceed with local sign-out even when offline
      }
    }
    clearPendingSyncQueueForUser(currentUserId);
    setAuthNotice(null);
    setSyncStatus('idle');
    setState((prev) => ({ ...prev, isAuthenticated: false }));
    setRoute('login');
  }, [stopMimiSpeechAndSound]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const trimmed = email.trim();
    if (!trimmed) return { error: 'Please enter your email address first.' };
    setRecoveryEmail(trimmed);
    if (isSupabaseConfigured && supabase) {
      try {
        const redirectTo = Capacitor.isNativePlatform()
          ? 'com.mimo.companion://auth-callback?type=recovery'
          : `${window.location.origin}?type=recovery`;
        const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
          redirectTo,
        });
        if (error) return { error: error.message };
        return { sent: true };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to send password reset email.' };
      }
    }
    return { error: 'Password reset requires a configured Supabase project.' };
  }, []);

  const updateAccountPassword = useCallback(async (newPassword: string, options?: { signOutAfter?: boolean }) => {
    if (newPassword.length < 6) {
      return { error: 'Password must be at least 6 characters.' };
    }
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) return { error: error.message };
        pendingRecoveryRef.current = false;
        if (options?.signOutAfter) {
          manualLogoutRef.current = true;
          await supabase.auth.signOut().catch(() => undefined);
          setState((prev) => ({ ...prev, isAuthenticated: false }));
        }
        return {};
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unable to update password.' };
      }
    }
    return { error: 'Changing password requires a signed-in Supabase account.' };
  }, []);

  // Update helpers
  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setState((prev) => {
        const profile = { ...prev.profile, ...patch };
        if (prev.isAuthenticated) void syncProfileToSupabase(profile).then(handleSyncResult);
        return { ...prev, profile };
      });
    },
    [handleSyncResult]
  );

  const updateUserPrefs = useCallback(
    (patch: Partial<UserPreferences>) => {
      setState((prev) => {
        const userPrefs = { ...prev.userPrefs, ...patch};
        if (prev.isAuthenticated) void syncUserPrefsToSupabase(prev.profile.id, userPrefs).then(handleSyncResult);
        return { ...prev, userPrefs };
      });
    },
    [handleSyncResult]
  );

  const updateVoicePrefs = useCallback(
    (patch: Partial<VoicePreferences>) => {
      setState((prev) => {
        const voicePrefs = { ...prev.voicePrefs, ...patch };
        if (prev.isAuthenticated) void syncVoicePrefsToSupabase(prev.profile.id, voicePrefs).then(handleSyncResult);
        return { ...prev, voicePrefs };
      });
    },
    [handleSyncResult]
  );

  const updateNotifSettings = useCallback(
    (patch: Partial<NotificationSettings>) => {
      if (patch.notificationsEnabled || patch.alarmAccessEnabled) {
        void requestAndroidAlarmPermissions();
      }
      setState((prev) => {
        const notifSettings = { ...prev.notifSettings, ...patch };
        if (prev.isAuthenticated) void syncNotifSettingsToSupabase(prev.profile.id, notifSettings).then(handleSyncResult);
        return { ...prev, notifSettings };
      });
    },
    [handleSyncResult]
  );

  // Alarm CRUD
  const saveAlarm = useCallback(
    (
      alarmInput: Omit<Alarm, 'id' | 'createdAt' | 'updatedAt' | 'snoozeCount' | 'skipNextDate'>,
      existingId?: string | null
    ) => {
      const now = new Date().toISOString();
      const snapshot = stateRef.current;
      const existing = existingId ? snapshot.alarms.find((a) => a.id === existingId) : null;
      const savedAlarm: Alarm = existing
        ? { ...existing, ...alarmInput, updatedAt: now }
        : {
            ...alarmInput,
            id: generateUuid(),
            skipNextDate: null,
            snoozeCount: 0,
            createdAt: now,
            updatedAt: now,
          };
      setState((prev) => {
        const prevExisting = existingId ? prev.alarms.find((a) => a.id === existingId) : null;
        const alarms = prevExisting
          ? prev.alarms.map((a) => (a.id === prevExisting.id ? savedAlarm : a))
          : [...prev.alarms, savedAlarm];
        return { ...prev, alarms };
      });
      if (snapshot.isAuthenticated) void upsertAlarmToSupabase(snapshot.profile.id, savedAlarm).then(handleSyncResult);
      void syncAlarmWithDeviceScheduler(savedAlarm, buildNativeMeta(savedAlarm, snapshot));
      return savedAlarm;
    },
    [handleSyncResult, buildNativeMeta]
  );

  const toggleAlarm = useCallback(
    (id: string) => {
      setState((prev) => {
        const alarms = prev.alarms.map((a) => {
          if (a.id !== id) return a;
          const next = { ...a, enabled: !a.enabled, updatedAt: new Date().toISOString() };
          if (prev.isAuthenticated) void upsertAlarmToSupabase(prev.profile.id, next).then(handleSyncResult);
          void syncAlarmWithDeviceScheduler(next, buildNativeMeta(next, prev));
          return next;
        });
        return { ...prev, alarms };
      });
    },
    [handleSyncResult, buildNativeMeta]
  );

  const duplicateAlarm = useCallback(
    (id: string) => {
      setState((prev) => {
        const orig = prev.alarms.find((a) => a.id === id);
        if (!orig) return prev;
        const now = new Date().toISOString();
        const copy: Alarm = {
          ...orig,
          id: generateUuid(),
          label: `${orig.label} (Copy)`,
          snoozeCount: 0,
          createdAt: now,
          updatedAt: now,
        };
        if (prev.isAuthenticated) void upsertAlarmToSupabase(prev.profile.id, copy).then(handleSyncResult);
        void syncAlarmWithDeviceScheduler(copy, buildNativeMeta(copy, prev));
        return { ...prev, alarms: [...prev.alarms, copy] };
      });
    },
    [handleSyncResult, buildNativeMeta]
  );

  const skipAlarmTomorrow = useCallback(
    (id: string) => {
      const tom = new Date();
      tom.setDate(tom.getDate() + 1);
      const skipStr = formatLocalYmd(tom);
      setState((prev) => {
        const alarms = prev.alarms.map((a) => {
          if (a.id !== id) return a;
          const next = { ...a, skipNextDate: skipStr, updatedAt: new Date().toISOString() };
          if (prev.isAuthenticated) void upsertAlarmToSupabase(prev.profile.id, next).then(handleSyncResult);
          void syncAlarmWithDeviceScheduler(next, buildNativeMeta(next, prev));
          return next;
        });
        return { ...prev, alarms };
      });
    },
    [handleSyncResult, buildNativeMeta]
  );

  const deleteAlarm = useCallback(
    (id: string) => {
      setState((prev) => {
        if (prev.isAuthenticated) {
          void deleteAlarmFromSupabase(prev.profile.id, id).then(handleSyncResult);
        }
        return {
          ...prev,
          alarms: prev.alarms.filter((a) => a.id !== id),
        };
      });
      void cancelDeviceAlarm(id);
    },
    [handleSyncResult]
  );

  // Reminder CRUD
  const saveReminder = useCallback(
    (
      input: Omit<Reminder, 'id' | 'createdAt' | 'updatedAt' | 'completed' | 'completedAt'>,
      existingId?: string | null
    ) => {
      const now = new Date().toISOString();
      const snapshot = stateRef.current;
      const existing = existingId ? snapshot.reminders.find((r) => r.id === existingId) : null;
      const saved: Reminder = existing
        ? { ...existing, ...input, updatedAt: now }
        : {
            ...input,
            id: generateUuid(),
            completed: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          };
      setState((prev) => {
        const prevExisting = existingId ? prev.reminders.find((r) => r.id === existingId) : null;
        const reminders = prevExisting
          ? prev.reminders.map((r) => (r.id === prevExisting.id ? saved : r))
          : [...prev.reminders, saved];
        return { ...prev, reminders };
      });
      if (snapshot.isAuthenticated) void upsertReminderToSupabase(snapshot.profile.id, saved).then(handleSyncResult);
      void syncReminderNotification(saved, snapshot.notifSettings.notificationsEnabled);
      return saved;
    },
    [handleSyncResult]
  );

  const saveReminderAndNotify = useCallback(
    async (
      input: Omit<Reminder, 'id' | 'createdAt' | 'updatedAt' | 'completed' | 'completedAt'>,
      existingId?: string | null
    ) => {
      const now = new Date().toISOString();
      const snapshot = stateRef.current;
      const existing = existingId ? snapshot.reminders.find((r) => r.id === existingId) : null;
      const saved: Reminder = existing
        ? { ...existing, ...input, updatedAt: now }
        : {
            ...input,
            id: generateUuid(),
            completed: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
          };
      setState((prev) => {
        const prevExisting = existingId ? prev.reminders.find((r) => r.id === existingId) : null;
        const reminders = prevExisting
          ? prev.reminders.map((r) => (r.id === prevExisting.id ? saved : r))
          : [...prev.reminders, saved];
        return { ...prev, reminders };
      });
      if (snapshot.isAuthenticated) void upsertReminderToSupabase(snapshot.profile.id, saved).then(handleSyncResult);
      const scheduleResult = await syncReminderNotification(saved, snapshot.notifSettings.notificationsEnabled);
      return { reminder: saved, scheduleResult };
    },
    [handleSyncResult]
  );

  const toggleReminderComplete = useCallback(
    (id: string) => {
      setState((prev) => {
        const now = new Date().toISOString();
        const today = todayIso();
        let completedRecurringToday = false;

        const reminders = prev.reminders.map((r) => {
          if (r.id !== id) return r;
          if (r.repeatRule !== 'never' && r.dueDate === today) {
            completedRecurringToday = true;
          }
          const next = applyReminderCompletion(r, now, today);
          if (prev.isAuthenticated) void upsertReminderToSupabase(prev.profile.id, next).then(handleSyncResult);
          void syncReminderNotification(next, prev.notifSettings.notificationsEnabled);
          return next;
        });

        const completedNonRecurring = reminders.filter((r) => r.completed && r.dueDate === today).length;
        const totalToday = Math.max(
          prev.profile.todayFocusTotal,
          reminders.filter((r) => r.dueDate === today).length + (completedRecurringToday ? 1 : 0)
        );
        const completedCount = completedRecurringToday
          ? Math.min(totalToday, Math.max(prev.profile.todayFocusCompleted + 1, completedNonRecurring))
          : completedNonRecurring;

        const profile = {
          ...prev.profile,
          todayFocusCompleted: completedCount,
          todayFocusTotal: totalToday,
        };
        return { ...prev, reminders, profile };
      });
    },
    [handleSyncResult]
  );

  const postponeReminder = useCallback(
    (id: string, minutes = 10) => {
      setState((prev) => {
        const reminders = prev.reminders.map((r) => {
          if (r.id !== id) return r;
          const [hStr, mStr] = r.dueTime.split(':');
          const dt = new Date();
          dt.setHours(Number(hStr), Number(mStr) + minutes, 0, 0);
          const nextTime = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
          const nextDate = formatLocalYmd(dt);
          const next = { ...r, dueDate: nextDate, dueTime: nextTime, updatedAt: new Date().toISOString() };
          if (prev.isAuthenticated) void upsertReminderToSupabase(prev.profile.id, next).then(handleSyncResult);
          void syncReminderNotification(next, prev.notifSettings.notificationsEnabled);
          return next;
        });
        return { ...prev, reminders };
      });
      setDueReminderBanner(null);
    },
    [handleSyncResult]
  );

  // Sync Android reminder notification tap, Done & Snooze actions into app state
  useEffect(() => {
    const applyNativeReminderAction = (payload: NativeReminderActionPayload) => {
      if (payload.action === 'open') {
        const exists = stateRef.current.reminders.some((r) => r.id === payload.reminderId);
        if (exists) {
          setEditingReminderId(payload.reminderId);
          setRoute('reminder_form');
        } else {
          setRoute('reminders');
        }
        return;
      }
      if (payload.action === 'done') {
        toggleReminderComplete(payload.reminderId);
        return;
      }
      if (payload.action === 'snooze') {
        const targetMs = payload.snoozeUntilMillis && payload.snoozeUntilMillis > 0
          ? payload.snoozeUntilMillis
          : Date.now() + 10 * 60_000;
        const dt = new Date(targetMs);
        const nextDate = formatLocalYmd(dt);
        const nextTime = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        setState((prev) => {
          const reminders = prev.reminders.map((r) => {
            if (r.id !== payload.reminderId) return r;
            const next = { ...r, dueDate: nextDate, dueTime: nextTime, updatedAt: new Date().toISOString() };
            if (prev.isAuthenticated) void upsertReminderToSupabase(prev.profile.id, next).then(handleSyncResult);
            return next;
          });
          return { ...prev, reminders };
        });
      }
    };

    let cleanup: (() => void) | undefined;
    void getPendingNativeReminderActions().then((actions) => {
      actions.forEach(applyNativeReminderAction);
    });
    void subscribeNativeReminderActions(applyNativeReminderAction).then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, [toggleReminderComplete, handleSyncResult]);

  const deleteReminder = useCallback(
    (id: string) => {
      setState((prev) => {
        if (prev.isAuthenticated) {
          void deleteReminderFromSupabase(prev.profile.id, id).then(handleSyncResult);
        }
        void cancelReminderNotification(id);
        return {
          ...prev,
          reminders: prev.reminders.filter((r) => r.id !== id),
        };
      });
    },
    [handleSyncResult]
  );

  // Sleep Session
  const startSleepSession = useCallback(
    (soundscape?: SleepSoundscape) => {
      const kind = soundscape ?? state.userPrefs.sleepSoundscape;
      updateUserPrefs({ sleepSoundscape: kind });
      setSleepRemainingSec(30 * 60);
      setSleepTimerRunning(true);
      setMimiExpressionState('sleeping');
      soundEngine.startSleepSoundscape(kind);
      setRoute('sleep_playing');
    },
    [state.userPrefs.sleepSoundscape, updateUserPrefs]
  );

  const toggleSleepPlayback = useCallback(() => {
    setSleepTimerRunning((running) => {
      if (running) {
        soundEngine.stopSleepSoundscape();
      } else {
        soundEngine.startSleepSoundscape(state.userPrefs.sleepSoundscape);
      }
      return !running;
    });
  }, [state.userPrefs.sleepSoundscape]);

  const stopSleepSession = useCallback(() => {
    soundEngine.stopSleepSoundscape();
    setSleepTimerRunning(false);
    setRoute('home');
  }, []);

  const submitMorningCheckin = useCallback(
    (mood: 'great' | 'okay' | 'not_really') => {
      const today = todayIso();
      setState((prev) => {
        const lastCheckin = prev.profile.lastCheckinDate;
        const incremented =
          lastCheckin === today
            ? prev.profile.streakDays
            : lastCheckin === addDaysToIsoDate(today, -1)
              ? prev.profile.streakDays + 1
              : 1;
        const profile: UserProfile = {
          ...prev.profile,
          streakDays: incremented,
          lastCheckinDate: today,
        };
        if (prev.isAuthenticated) void syncProfileToSupabase(profile);
        return { ...prev, profile };
      });
      setMimiExpressionState(mood === 'not_really' ? 'caring' : 'happy');
      soundEngine.playExpressionSfx(mood === 'not_really' ? 'caring' : 'happy');
      setRoute('home');
    },
    []
  );

  const value = useMemo<MimoContextValue>(
    () => ({
      route,
      navigate,
      theme,
      setTheme,
      splashProgress,
      splashMessage,
      recoveryEmail,
      setRecoveryEmail,
      isOnline,
      syncStatus,
      authNotice,
      dismissAuthNotice: () => setAuthNotice(null),
      voiceNotice,
      dismissVoiceNotice: () => setVoiceNotice(null),
      state,
      mimiExpression,
      setMimiExpression,
      isSpeaking,
      speechCompletedCount,
      speakAsMimi,
      stopMimiSpeechAndSound,
      weather,
      refreshWeather,
      editingAlarmId,
      setEditingAlarmId,
      editingReminderId,
      setEditingReminderId,
      activeAlarm,
      dueReminderBanner,
      dismissDueReminderBanner: () => setDueReminderBanner(null),
      loginWithEmail,
      signupWithEmail,
      loginWithGoogle,
      logout,
      sendPasswordReset,
      updateAccountPassword,
      updateProfile,
      updateUserPrefs,
      updateVoicePrefs,
      updateNotifSettings,
      saveAlarm,
      toggleAlarm,
      duplicateAlarm,
      skipAlarmTomorrow,
      deleteAlarm,
      triggerAlarmRing,
      snoozeActiveAlarm,
      dismissActiveAlarm,
      saveReminder,
      saveReminderAndNotify,
      toggleReminderComplete,
      postponeReminder,
      deleteReminder,
      sleepTimerRunning,
      sleepRemainingSec,
      startSleepSession,
      toggleSleepPlayback,
      stopSleepSession,
      submitMorningCheckin,
    }),
    [
      route,
      navigate,
      theme,
      splashProgress,
      splashMessage,
      recoveryEmail,
      isOnline,
      syncStatus,
      authNotice,
      voiceNotice,
      state,
      mimiExpression,
      setMimiExpression,
      isSpeaking,
      speechCompletedCount,
      speakAsMimi,
      stopMimiSpeechAndSound,
      weather,
      refreshWeather,
      editingAlarmId,
      editingReminderId,
      activeAlarm,
      dueReminderBanner,
      loginWithEmail,
      signupWithEmail,
      loginWithGoogle,
      logout,
      sendPasswordReset,
      updateAccountPassword,
      updateProfile,
      updateUserPrefs,
      updateVoicePrefs,
      updateNotifSettings,
      saveAlarm,
      toggleAlarm,
      duplicateAlarm,
      skipAlarmTomorrow,
      deleteAlarm,
      triggerAlarmRing,
      snoozeActiveAlarm,
      dismissActiveAlarm,
      saveReminder,
      saveReminderAndNotify,
      toggleReminderComplete,
      postponeReminder,
      deleteReminder,
      sleepTimerRunning,
      sleepRemainingSec,
      startSleepSession,
      toggleSleepPlayback,
      stopSleepSession,
      submitMorningCheckin,
    ]
  );

  return <MimoContext.Provider value={value}>{children}</MimoContext.Provider>;
};

export function useMimo() {
  const ctx = useContext(MimoContext);
  if (!ctx) throw new Error('useMimo must be used inside MimoProvider');
  return ctx;
}
