import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isValidUuid, LOCAL_PROFILE_UUID } from '../utils/uuid';
import type {
  Alarm,
  NotificationSettings,
  Reminder,
  UserPreferences,
  UserProfile,
  VoicePreferences,
} from '../types/mimo';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

const PENDING_SYNC_KEY = 'mimo_pending_sync_v1';

export interface WorkspacePayload {
  profile: UserProfile | null;
  userPrefs: UserPreferences | null;
  voicePrefs: VoicePreferences | null;
  notifSettings: NotificationSettings | null;
  alarms: Alarm[];
  reminders: Reminder[];
}

export type WorkspaceFetchResult =
  | { ok: true; data: WorkspacePayload }
  | { ok: false; authExpired?: boolean; networkError?: boolean; error: string };

export interface SyncMutationResult {
  ok: boolean;
  queued?: boolean;
  authExpired?: boolean;
  error?: string;
}

export type PendingSyncOp =
  | { kind: 'upsert_profile'; userId: string; entityId: string; payload: UserProfile; ts: number }
  | { kind: 'upsert_user_prefs'; userId: string; entityId: string; payload: UserPreferences; ts: number }
  | { kind: 'upsert_voice_prefs'; userId: string; entityId: string; payload: VoicePreferences; ts: number }
  | { kind: 'upsert_notif_settings'; userId: string; entityId: string; payload: NotificationSettings; ts: number }
  | { kind: 'upsert_alarm'; userId: string; entityId: string; payload: Alarm; ts: number }
  | { kind: 'delete_alarm'; userId: string; entityId: string; ts: number }
  | { kind: 'upsert_reminder'; userId: string; entityId: string; payload: Reminder; ts: number }
  | { kind: 'delete_reminder'; userId: string; entityId: string; ts: number };

export function canSyncUserUuid(userId: string): boolean {
  return Boolean(supabase && isValidUuid(userId) && userId !== LOCAL_PROFILE_UUID);
}

export function isAuthExpiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; message?: string };
  if (e.status === 401 || e.code === 'PGRST301' || e.code === '401') return true;
  const msg = e.message ?? '';
  return /jwt expired|invalid jwt|refresh token|session.*expired|not authenticated|unauthorized/i.test(msg);
}

export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : '';
  return /failed to fetch|network|fetcherror|load failed|timeout|offline|err_internet/i.test(msg);
}

function opGroupKey(op: PendingSyncOp): string {
  const family =
    op.kind === 'upsert_alarm' || op.kind === 'delete_alarm'
      ? 'alarm'
      : op.kind === 'upsert_reminder' || op.kind === 'delete_reminder'
        ? 'reminder'
        : op.kind;
  return `${op.userId}:${family}:${op.entityId}`;
}

export function getPendingSyncQueue(): PendingSyncOp[] {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncOp[]) : [];
  } catch {
    return [];
  }
}

function savePendingSyncQueue(ops: PendingSyncOp[]) {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(ops));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueSyncOp(op: PendingSyncOp) {
  const current = getPendingSyncQueue();
  const key = opGroupKey(op);
  const filtered = current.filter((item) => opGroupKey(item) !== key);
  filtered.push(op);
  savePendingSyncQueue(filtered);
}

export function clearPendingSyncQueueForUser(userId: string) {
  const remaining = getPendingSyncQueue().filter((item) => item.userId !== userId);
  savePendingSyncQueue(remaining);
}

async function tryRefreshSession(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.auth.refreshSession();
    return Boolean(!error && data.session);
  } catch {
    return false;
  }
}

async function queryWorkspaceOnce(client: SupabaseClient, userId: string): Promise<WorkspaceFetchResult> {
  try {
    const [profileRes, prefsRes, voiceRes, notifRes, alarmsRes, remindersRes] = await Promise.all([
      client.from('profiles').select('*').eq('id', userId).maybeSingle(),
      client.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
      client.from('voice_preferences').select('*').eq('user_id', userId).maybeSingle(),
      client.from('notification_settings').select('*').eq('user_id', userId).maybeSingle(),
      client.from('alarms').select('*').eq('user_id', userId).order('hour', { ascending: true }),
      client.from('reminders').select('*').eq('user_id', userId).order('due_date', { ascending: true }),
    ]);

    const firstError =
      profileRes.error ??
      prefsRes.error ??
      voiceRes.error ??
      notifRes.error ??
      alarmsRes.error ??
      remindersRes.error;

    if (firstError) {
      return {
        ok: false,
        authExpired: isAuthExpiredError(firstError),
        networkError: isNetworkError(firstError),
        error: firstError.message,
      };
    }

    return {
      ok: true,
      data: {
        profile: profileRes.data
          ? ({
              id: profileRes.data.id,
              name: profileRes.data.name,
              email: profileRes.data.email,
              streakDays: profileRes.data.streak_days,
              lastCheckinDate: profileRes.data.last_checkin_date,
              todayFocus: profileRes.data.today_focus,
              todayFocusCompleted: profileRes.data.today_focus_completed,
              todayFocusTotal: profileRes.data.today_focus_total,
            } satisfies UserProfile)
          : null,
        userPrefs: prefsRes.data
          ? ({
              uiLanguage: 'en',
              spokenLanguage: prefsRes.data.spoken_language,
              defaultSnoozeMinutes: prefsRes.data.default_snooze_minutes,
              onboardingCompleted: prefsRes.data.onboarding_completed,
              sleepSoundscape: prefsRes.data.sleep_soundscape,
              bedtimeReminderEnabled: prefsRes.data.bedtime_reminder_enabled,
              bedtimeReminderTime: prefsRes.data.bedtime_reminder_time,
            } satisfies UserPreferences)
          : null,
        voicePrefs: voiceRes.data
          ? ({
              personality: voiceRes.data.personality,
              voiceTone: voiceRes.data.voice_tone,
              energy: voiceRes.data.energy,
              voiceStyle: voiceRes.data.voice_style,
              voiceName: voiceRes.data.voice_name,
            } satisfies VoicePreferences)
          : null,
        notifSettings: notifRes.data
          ? ({
              notificationsEnabled: notifRes.data.notifications_enabled,
              alarmAccessEnabled: notifRes.data.alarm_access_enabled,
              locationEnabled: notifRes.data.location_enabled,
              microphoneEnabled: notifRes.data.microphone_enabled,
              soundEnabled: notifRes.data.sound_enabled,
              volume: notifRes.data.volume,
            } satisfies NotificationSettings)
          : null,
        alarms: (alarmsRes.data ?? []).map(
          (a): Alarm => ({
            id: a.id,
            hour: a.hour,
            minute: a.minute,
            alarmDate: a.alarm_date ?? null,
            label: a.label,
            repeatDays: a.repeat_days ?? [],
            enabled: a.enabled,
            voiceStyle: a.voice_style,
            skipNextDate: a.skip_next_date,
            snoozeCount: a.snooze_count ?? 0,
            createdAt: a.created_at,
            updatedAt: a.updated_at,
          })
        ),
        reminders: (remindersRes.data ?? []).map(
          (r): Reminder => ({
            id: r.id,
            title: r.title,
            description: r.description ?? '',
            dueDate: r.due_date,
            dueTime: r.due_time,
            category: r.category,
            repeatRule: r.repeat_rule,
            completed: r.completed,
            completedAt: r.completed_at,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          })
        ),
      },
    };
  } catch (err) {
    return {
      ok: false,
      authExpired: isAuthExpiredError(err),
      networkError: isNetworkError(err),
      error: err instanceof Error ? err.message : 'Workspace fetch failed',
    };
  }
}

export async function fetchUserWorkspace(userId: string): Promise<WorkspaceFetchResult> {
  if (!canSyncUserUuid(userId) || !supabase) {
    return { ok: false, networkError: false, error: 'Supabase sync unavailable for local session' };
  }

  const first = await queryWorkspaceOnce(supabase, userId);
  if (first.ok) return first;

  if (first.authExpired) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return queryWorkspaceOnce(supabase, userId);
    }
  }

  return first;
}

async function executeWithQueue(
  op: PendingSyncOp,
  runner: (client: SupabaseClient) => Promise<{ error: { message: string; status?: number; code?: string } | null }>
): Promise<SyncMutationResult> {
  if (!canSyncUserUuid(op.userId) || !supabase) {
    return { ok: true };
  }
  if (!isValidUuid(op.entityId)) {
    return { ok: false, error: 'Invalid UUID identifier' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueSyncOp(op);
    return { ok: false, queued: true, error: 'Offline — queued for sync' };
  }

  try {
    let res = await runner(supabase);
    if (res.error && isAuthExpiredError(res.error)) {
      const refreshed = await tryRefreshSession();
      if (refreshed) {
        res = await runner(supabase);
      }
    }

    if (res.error) {
      if (isAuthExpiredError(res.error)) {
        enqueueSyncOp(op);
        return { ok: false, authExpired: true, queued: true, error: res.error.message };
      }
      if (isNetworkError(res.error)) {
        enqueueSyncOp(op);
        return { ok: false, queued: true, error: res.error.message };
      }
      return { ok: false, error: res.error.message };
    }

    return { ok: true };
  } catch (err) {
    if (isNetworkError(err) || isAuthExpiredError(err)) {
      enqueueSyncOp(op);
      return {
        ok: false,
        queued: true,
        authExpired: isAuthExpiredError(err),
        error: err instanceof Error ? err.message : 'Network error',
      };
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Sync failed' };
  }
}

export async function syncProfileToSupabase(profile: UserProfile): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_profile', userId: profile.id, entityId: profile.id, payload: profile, ts: Date.now() },
    async (client) =>
      client.from('profiles').upsert({
        id: profile.id,
        name: profile.name,
        email: profile.email,
        streak_days: profile.streakDays,
        last_checkin_date: profile.lastCheckinDate,
        today_focus: profile.todayFocus,
        today_focus_completed: profile.todayFocusCompleted,
        today_focus_total: profile.todayFocusTotal,
      })
  );
}

export async function syncUserPrefsToSupabase(userId: string, prefs: UserPreferences): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_user_prefs', userId, entityId: userId, payload: prefs, ts: Date.now() },
    async (client) =>
      client.from('user_preferences').upsert(
        {
          user_id: userId,
          ui_language: 'en',
          spoken_language: prefs.spokenLanguage,
          default_snooze_minutes: prefs.defaultSnoozeMinutes,
          onboarding_completed: prefs.onboardingCompleted,
          sleep_soundscape: prefs.sleepSoundscape,
          bedtime_reminder_enabled: prefs.bedtimeReminderEnabled,
          bedtime_reminder_time: prefs.bedtimeReminderTime,
        },
        { onConflict: 'user_id' }
      )
  );
}

export async function syncVoicePrefsToSupabase(userId: string, voice: VoicePreferences): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_voice_prefs', userId, entityId: userId, payload: voice, ts: Date.now() },
    async (client) =>
      client.from('voice_preferences').upsert(
        {
          user_id: userId,
          personality: voice.personality,
          voice_tone: voice.voiceTone,
          energy: voice.energy,
          voice_style: voice.voiceStyle,
          voice_name: voice.voiceName,
        },
        { onConflict: 'user_id' }
      )
  );
}

export async function syncNotifSettingsToSupabase(
  userId: string,
  notif: NotificationSettings
): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_notif_settings', userId, entityId: userId, payload: notif, ts: Date.now() },
    async (client) =>
      client.from('notification_settings').upsert(
        {
          user_id: userId,
          notifications_enabled: notif.notificationsEnabled,
          alarm_access_enabled: notif.alarmAccessEnabled,
          location_enabled: notif.locationEnabled,
          microphone_enabled: notif.microphoneEnabled,
          sound_enabled: notif.soundEnabled,
          volume: notif.volume,
        },
        { onConflict: 'user_id' }
      )
  );
}

export async function upsertAlarmToSupabase(userId: string, alarm: Alarm): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_alarm', userId, entityId: alarm.id, payload: alarm, ts: Date.now() },
    async (client) =>
      client.from('alarms').upsert({
        id: alarm.id,
        user_id: userId,
        hour: alarm.hour,
        minute: alarm.minute,
        alarm_date: alarm.alarmDate ?? null,
        label: alarm.label,
        repeat_days: alarm.repeatDays,
        enabled: alarm.enabled,
        voice_style: alarm.voiceStyle,
        skip_next_date: alarm.skipNextDate,
        snooze_count: alarm.snoozeCount,
      })
  );
}

export async function deleteAlarmFromSupabase(userId: string, alarmId: string): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'delete_alarm', userId, entityId: alarmId, ts: Date.now() },
    async (client) => client.from('alarms').delete().eq('id', alarmId).eq('user_id', userId)
  );
}

export async function upsertReminderToSupabase(userId: string, reminder: Reminder): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'upsert_reminder', userId, entityId: reminder.id, payload: reminder, ts: Date.now() },
    async (client) =>
      client.from('reminders').upsert({
        id: reminder.id,
        user_id: userId,
        title: reminder.title,
        description: reminder.description,
        due_date: reminder.dueDate,
        due_time: reminder.dueTime,
        category: reminder.category,
        repeat_rule: reminder.repeatRule,
        completed: reminder.completed,
        completed_at: reminder.completedAt,
      })
  );
}

export async function deleteReminderFromSupabase(userId: string, reminderId: string): Promise<SyncMutationResult> {
  return executeWithQueue(
    { kind: 'delete_reminder', userId, entityId: reminderId, ts: Date.now() },
    async (client) => client.from('reminders').delete().eq('id', reminderId).eq('user_id', userId)
  );
}

export async function flushPendingSyncQueue(userId: string): Promise<{ flushed: number; authExpired: boolean }> {
  if (!canSyncUserUuid(userId) || !supabase) {
    return { flushed: 0, authExpired: false };
  }
  const all = getPendingSyncQueue();
  const mine = all.filter((op) => op.userId === userId).sort((a, b) => a.ts - b.ts);
  if (mine.length === 0) return { flushed: 0, authExpired: false };

  const others = all.filter((op) => op.userId !== userId);
  const failed: PendingSyncOp[] = [];
  let flushed = 0;
  let authExpired = false;

  for (const op of mine) {
    let res: SyncMutationResult;
    switch (op.kind) {
      case 'upsert_profile':
        res = await syncProfileToSupabase(op.payload);
        break;
      case 'upsert_user_prefs':
        res = await syncUserPrefsToSupabase(op.userId, op.payload);
        break;
      case 'upsert_voice_prefs':
        res = await syncVoicePrefsToSupabase(op.userId, op.payload);
        break;
      case 'upsert_notif_settings':
        res = await syncNotifSettingsToSupabase(op.userId, op.payload);
        break;
      case 'upsert_alarm':
        res = await upsertAlarmToSupabase(op.userId, op.payload);
        break;
      case 'delete_alarm':
        res = await deleteAlarmFromSupabase(op.userId, op.entityId);
        break;
      case 'upsert_reminder':
        res = await upsertReminderToSupabase(op.userId, op.payload);
        break;
      case 'delete_reminder':
        res = await deleteReminderFromSupabase(op.userId, op.entityId);
        break;
    }

    if (res.ok) {
      flushed++;
    } else {
      if (res.authExpired) authExpired = true;
      failed.push(op);
    }
  }

  savePendingSyncQueue([...others, ...failed]);
  return { flushed, authExpired };
}
